"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AppContext, type SyncState } from "./app";
import { Shell } from "./shell";
import { configured, supabase, transport } from "@/lib/client";
import { Store } from "@/lib/store";
import { deleteDb, idbDisk } from "@/lib/idb";
import { syncOnce } from "@/lib/sync";
import { SETTINGS_ID, templateRecords } from "@/lib/template";
import { connections, refreshOutlook, syncStrava } from "@/lib/connections";
import { seenNow, skippedDays, type Seen } from "@/lib/dates";

type User = { id: string; email: string };
const KEY = "2027.user";

function SignedIn({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [store, setStore] = useState<Store | null>(null);
  const [sync, setSync] = useState<SyncState>({ state: "idle" });
  const [fatal, setFatal] = useState("");
  const running = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const ref = useRef<Store | null>(null);

  const syncNow = useCallback(async () => {
    const s = ref.current;
    if (!s) return;
    if (!navigator.onLine) { setSync((v) => ({ ...v, state: "offline" })); return; }
    if (running.current) { again.current = true; return running.current; }
    running.current = (async () => {
      setSync((v) => ({ ...v, state: "syncing" }));
      try {
        const { data, error } = await supabase().auth.getSession();
        if (error) throw error;
        if (!data.session) throw new Error("Your sign-in ended. Press Sign in again. Nothing saved here is lost.");
        do { again.current = false; await syncOnce(s, transport); } while (again.current);
        setSync({ state: "idle", at: Date.now() });
      } catch (e) {
        const message = (e as Error).message;
        setSync((v) => ({ ...v, state: /fetch|network|load failed/i.test(message) ? "offline" : "error", message }));
      } finally { running.current = null; }
    })();
    return running.current;
  }, []);

  useEffect(() => {
    let alive = true, timer: ReturnType<typeof setTimeout>;
    const s = new Store(idbDisk(`2027-${user.id}`));
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(`2027-${user.id}`) : null;
    s.onError = () => setFatal("This device could not save. Free up storage, then reload. Do not keep typing.");
    s.onLocalChange = () => { clearTimeout(timer); timer = setTimeout(() => { syncNow(); s.flushed().then(() => channel?.postMessage("changed")); }, 700); };
    if (channel) channel.onmessage = async () => {
      const { rows } = await idbDisk(`2027-${user.id}`).load();
      await s.applyRemote(rows, s.meta.cursor ?? 0);
    };
    const extras = () => {
      if (!navigator.onLine) return;
      if (connections(s).outlook && Date.now() - (s.meta.outlook?.at ?? 0) > 15 * 60_000) refreshOutlook(s);
      if (connections(s).strava && Date.now() - (s.meta.strava?.at ?? 0) > 60 * 60_000) syncStrava(s).catch(() => {});
    };
    const wake = () => { if (document.visibilityState === "visible") syncNow().then(extras); };
    (async () => {
      try { await s.load(); } catch { setFatal("This browser blocks on-device storage. Turn off Private Browsing and reload."); return; }
      if (!alive) return;
      ref.current = s;
      navigator.storage?.persist?.();
      // first launch on a new device: fetch what exists before adding the starting layout
      if (!s.rows.size && navigator.onLine) await Promise.race([syncNow(), new Promise((r) => setTimeout(r, 6000))]);
      s.seed(templateRecords());
      if (s.get("card-top3")?.name === "Top 3 today") s.put("card", { name: "Today" }, "card-top3");
      const fresh = new Map(templateRecords().map((r) => [r.id, r.data]));
      const recolor = (type: string, id: string, field: string, old: string) => { if (s.get(id)?.[field] === old) s.put(type, { [field]: fresh.get(id)![field] }, id); };
      recolor("settings", SETTINGS_ID, "accent", "#c9a75c");
      if (s.get(SETTINGS_ID) && !s.get(SETTINGS_ID)!.orange) { recolor("settings", SETTINGS_ID, "accent", "#409cff"); s.put("settings", { orange: true }, SETTINGS_ID); }
      recolor("settings", SETTINGS_ID, "background", "#1f1020");
      recolor("settings", SETTINGS_ID, "text", "#f4ead8");
      for (const [key, old] of [["learn", "#c9a75c"], ["earn", "#8fae8b"], ["return", "#c98a8a"], ["health", "#8aa6c9"], ["family", "#b79ad1"]]) recolor("area", `area-${key}`, "color", old);
      recolor("area", "area-learn", "color", "#409cff");
      recolor("area", "area-family", "color", "#bf7dff");
      recolor("settings", SETTINGS_ID, "accent", "#ffb287");
      s.forgetHistory();
      if (alive) setStore(s);
      syncNow().then(extras);
    })();
    window.addEventListener("online", wake);
    window.addEventListener("offline", wake);
    const offline = () => setSync((v) => ({ ...v, state: "offline" }));
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", wake);
    const poll = setInterval(wake, 30_000);
    return () => {
      alive = false; clearInterval(poll); clearTimeout(timer); channel?.close();
      window.removeEventListener("online", wake); window.removeEventListener("offline", wake); window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [user.id, syncNow]);

  // remember where you were, so a flight that skips a date does not break streaks
  useEffect(() => {
    if (!store) return;
    const note = () => {
      const now = seenNow();
      const prev: Seen | undefined = store.meta.seen;
      if (prev) for (const d of skippedDays(prev, now)) store.put("skip", { date: d }, `skip:${d}`, "Travel day");
      store.setMeta("seen", now);
    };
    note();
    const id = setInterval(note, 60_000);
    document.addEventListener("visibilitychange", note);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", note); };
  }, [store]);

  const signOut = async () => {
    await syncNow();
    const left = ref.current?.dirty().length ?? 0;
    if (left && !window.confirm(`${left} change(s) have not synced and will be lost. Sign out anyway?`)) return;
    await ref.current?.flushed();
    await supabase().auth.signOut({ scope: "local" }).catch(() => {});
    await deleteDb(`2027-${user.id}`);
    localStorage.removeItem(KEY);
    onSignOut();
  };

  // keeps everything on this device; the same account picks it straight back up
  const signInAgain = () => { localStorage.removeItem(KEY); onSignOut(); };

  if (fatal) return <p className="p-8">{fatal}</p>;
  if (!store) return <p className="p-8">Loading…</p>;
  return (
    <AppContext.Provider value={{ store, sync, syncNow, signOut, signInAgain, email: user.email }}>
      <Shell />
    </AppContext.Provider>
  );
}

function SignIn({ onUser }: { onUser: (u: User) => void }) {
  const [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [mode, setMode] = useState<"in" | "up">("in");
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg("");
    const auth = supabase().auth;
    const { data, error } = mode === "in" ? await auth.signInWithPassword({ email, password }) : await auth.signUp({ email, password });
    setBusy(false);
    if (error) setMsg(/database error/i.test(error.message) ? "Sign-ups are off. Ask the owner to invite you." : /fetch/i.test(error.message) ? "You are offline. The first sign-in needs internet." : error.message);
    else if (data.session && data.user) onUser({ id: data.user.id, email: data.user.email ?? email });
    else setMsg("Check your email to confirm, then sign in.");
  };
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 p-5">
      <h1 className="text-6xl">2027</h1>
      <p className="muted">Be productive, not busy.</p>
      <form className="card flex flex-col gap-3" onSubmit={submit}>
        <label className="flex flex-col gap-1"><span className="muted text-sm">Email</span><input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="flex flex-col gap-1"><span className="muted text-sm">Password</span><input className="input" type="password" minLength={8} autoComplete={mode === "in" ? "current-password" : "new-password"} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button className="btn btn-gold" type="submit" disabled={busy}>{busy ? "One moment…" : mode === "in" ? "Sign in" : "Create account"}</button>
        {msg && <p role="alert" className="text-sm">{msg}</p>}
      </form>
      <button type="button" className="btn btn-quiet" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(""); }}>{mode === "in" ? "First time or invited? Create an account" : "I already have an account"}</button>
    </div>
  );
}

export function Root() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register(`/sw.js?v=${process.env.NEXT_PUBLIC_BUILD_ID}`);
    try { setUser(JSON.parse(localStorage.getItem(KEY) ?? "null")); } catch { setUser(null); }
  }, []);
  if (!configured) return <div className="mx-auto max-w-md p-6"><h1 className="text-3xl">Almost there</h1><p>This copy is not connected to a database yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel, then redeploy. SETUP.md walks you through it.</p></div>;
  if (user === undefined) return <p className="p-8">Loading…</p>;
  if (!user) return <SignIn onUser={(u) => { localStorage.setItem(KEY, JSON.stringify(u)); setUser(u); }} />;
  return <SignedIn key={user.id} user={user} onSignOut={() => { setUser(null); location.hash = ""; }} />;
}
