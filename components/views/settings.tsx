"use client";
import { useEffect, useState } from "react";
import { useApp, useStore } from "../app";
import { Button, Card, Page } from "../ui";
import { Collection, Form } from "../editor";
import { rpc } from "@/lib/client";
import { api } from "@/lib/client";
import { exportAll, importAll } from "@/lib/backup";
import { MAX_CALENDARS } from "@/lib/agenda";
import { connections, refreshOutlook, setConnection, syncStrava } from "@/lib/connections";
import { sortDates } from "@/lib/agenda";
import { LOCKED, SETTINGS_ID, templateRecords } from "@/lib/template";

function Outlook() {
  const store = useStore();
  const [url, setUrl] = useState(""), [msg, setMsg] = useState("");
  const { outlook: on, outlookCount } = connections(store);
  const count: number = on ? outlookCount ?? 1 : 0;
  const at = store.meta.outlook?.at;
  const run = async (change: Parameters<typeof refreshOutlook>[1], done: string) => {
    setMsg("Working…");
    try { await refreshOutlook(store, change); setUrl(""); setMsg(store.meta.outlook?.error ? "" : done); }
    catch (e) { setMsg((e as Error).message); }
  };
  return (
    <Card title="Calendars" note={count ? `${count} connected` : "Optional"}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex min-h-12 items-center justify-between gap-2 border-b border-line">
          <span>Calendar {i + 1}</span>
          <Button tone="quiet" onClick={() => run({ remove: i }, "Removed.")}>Remove</Button>
        </div>
      ))}
      {count > 0 && <div className="flex flex-wrap items-center justify-between gap-2 py-2">
        <p className="muted text-sm">Last sync: {at ? new Date(at).toLocaleString() : "not on this device yet"}</p>
        <Button onClick={() => run(undefined, "Updated.")}>Sync now</Button>
      </div>}
      {store.meta.outlook?.error && <p className="text-[#e58b7b]">{store.meta.outlook.error}</p>}
      {count < MAX_CALENDARS && <>
        {!count && <>
          <ol className="muted mb-2 list-decimal pl-5 text-sm">
            <li>On a computer, open outlook.office.com (school or work) or outlook.live.com (personal).</li><li>Settings (gear) → Calendar → Shared calendars.</li>
            <li>Under Publish a calendar, pick your calendar and “Can view all details”, then Publish.</li><li>Copy the ICS link and paste it here.</li>
          </ol>
          <p className="muted mb-2 text-xs">Google and iCloud calendar links work too. No “Publish a calendar” option means your school or employer has turned it off.</p>
        </>}
        <form className="flex gap-2 py-2" onSubmit={(e) => { e.preventDefault(); if (url.trim()) run({ url: url.trim() }, "Connected."); }}>
          <input className="input min-w-0 flex-1" type="password" autoComplete="off" aria-label="ICS link" placeholder={count ? "Paste another link" : "Paste ICS link"} value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="btn btn-gold" type="submit">{count ? "Add" : "Connect"}</button>
        </form>
      </>}
      {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
    </Card>
  );
}

function Strava({ result }: { result: string | null }) {
  const store = useStore();
  const on = connections(store).strava;
  const [id, setId] = useState(""), [secret, setSecret] = useState(""), [msg, setMsg] = useState("");
  useEffect(() => {
    if (result === "ok") { setConnection(store, { strava: true }); setMsg("Strava connected."); }
    else if (result === "noscope") setMsg("Strava was connected without permission to read activities. Try again and leave the box ticked.");
    else if (result) setMsg("Strava did not connect. Check your keys and try again.");
  }, [result, store]);
  const run = async (fn: () => Promise<string>) => { setMsg("Working…"); try { setMsg(await fn()); } catch (e) { setMsg((e as Error).message); } };
  return (
    <Card title="Strava" note={on ? "Connected" : "Optional"}>
      {on ? <div className="flex flex-wrap gap-2">
        <Button onClick={() => run(async () => { const [a, s] = await syncStrava(store); return `${a} added, ${s} duplicates skipped.`; })}>Sync now</Button>
        <Button tone="danger" onClick={() => run(async () => { await api("/api/strava/sync", { disconnect: true }); setConnection(store, { strava: false }); return "Disconnected."; })}>Disconnect</Button>
      </div> : <>
        <ol className="muted mb-2 list-decimal pl-5 text-sm">
          <li>Strava’s API needs a paid Strava subscription. Without one, log by hand or import GPX/TCX in Workouts.</li>
          <li>Go to strava.com/settings/api and create an app.</li>
          <li>Set “Authorization Callback Domain” to <b>{typeof location !== "undefined" ? location.hostname : "your site’s address"}</b>.</li>
          <li>Copy the Client ID and Client Secret here.</li>
        </ol>
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await api("/api/strava/connect", { clientId: id, clientSecret: secret }); location.href = r.url; return "Opening Strava…"; }); }}>
          <input className="input" inputMode="numeric" aria-label="Client ID" placeholder="Client ID" value={id} onChange={(e) => setId(e.target.value)} required />
          <input className="input" type="password" autoComplete="off" aria-label="Client Secret" placeholder="Client Secret" value={secret} onChange={(e) => setSecret(e.target.value)} required />
          <button className="btn btn-gold" type="submit">Connect Strava</button>
        </form>
      </>}
      {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
    </Card>
  );
}

export function Data() {
  const store = useStore();
  const [msg, setMsg] = useState("");
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(exportAll(store), null, 1)], { type: "application/json" }));
    a.download = `2027-backup-${new Date().toLocaleDateString("en-CA")}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  return (
    <Card title="Your data">
      <p className="muted mb-2 text-sm">Export holds everything you typed and every photo. Connection links and keys are not included.</p>
      <Button tone="gold" onClick={download}>Export everything</Button>
      <label className="mt-3 flex flex-col gap-1"><span className="muted text-sm">Import a 2027 file</span>
        <input type="file" accept=".json,application/json" className="input" onChange={async (e) => {
          const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
          try { setMsg(`${importAll(store, JSON.parse(await file.text()))} items imported.`); } catch (err) { setMsg(err instanceof SyntaxError ? "That file is damaged or not a 2027 export." : (err as Error).message); }
        }} />
      </label>
      {msg && <p role="status" className="mt-2">{msg}</p>}
    </Card>
  );
}

function Invites() {
  const [info, setInfo] = useState<{ owner: boolean; on?: boolean; emails?: string[] } | null>(null);
  const [email, setEmail] = useState(""), [msg, setMsg] = useState("");
  useEffect(() => { rpc("get_invites").then(setInfo).catch(() => setMsg("Connect to the internet to manage invites.")); }, []);
  const save = async (on: boolean, emails: string[]) => {
    const before = info;
    setInfo({ owner: true, on, emails }); setMsg("Saving…");
    try { await rpc("set_invites", { enabled: on, emails }); setMsg("Saved."); } catch (e) { setInfo(before); setMsg((e as Error).message); }
  };
  if (info && !info.owner) return null;
  return (
    <Card title="Sign-ups" note={info?.on ? "Invited only" : "Off"}>
      {info && <>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-6 w-6" checked={!!info.on} onChange={(e) => save(e.target.checked, info.emails ?? [])} />Let invited friends create an account</label>
        {info.emails?.map((m) => <div key={m} className="flex items-center justify-between border-b border-line py-1"><span>{m}</span><Button tone="quiet" onClick={() => save(!!info.on, info.emails!.filter((x) => x !== m))}>Remove</Button></div>)}
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (email.trim()) save(!!info.on, [...(info.emails ?? []), email.trim().toLowerCase()]); setEmail(""); }}>
          <input className="input min-w-0 flex-1" type="email" aria-label="Friend's email" placeholder="Friend's email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn" type="submit">Invite</button>
        </form>
        <p className="muted mt-1 text-xs">Invited friends get their own private space. They cannot see yours.</p>
      </>}
      {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
    </Card>
  );
}

export function SettingsView({ part, query }: { part: string; query: URLSearchParams }) {
  const store = useStore();
  const { email, signOut, signInAgain, sync, syncNow } = useApp();
  const s = store.get(SETTINGS_ID) ?? ({} as any);
  const pending = store.dirty().length;
  const show = (name: string) => !part || part === name;
  const [colors, setColors] = useState(0);
  return (
    <Page title="Settings" back={part ? ["settings", "Settings"] : undefined}>
      {show("connections") && <><Outlook /><Strava result={query.get("strava")} /></>}
      {show("dates") && <Card title="Dates and countdowns">
        <Collection type="date" reorder hideable items={sortDates(store.all("date"))} addLabel="Add date"
          fields={[{ key: "title", label: "What", required: true }, { key: "date", label: "Starts", type: "date" }, { key: "end", label: "Ends", type: "date" }, { key: "note", label: "Note" }]}
          sub={(d) => [d.date ?? "Date needed", d.end && `to ${d.end}`, d.note].filter(Boolean).join(" ")} />
      </Card>}
      {show("you") && <Card title="You and your targets">
        <Form key={colors} fields={[{ key: "name", label: "Name in the greeting" }, { key: "screenLimit", label: "Screen time limit per day (minutes)", type: "number" }, { key: "sleepTarget", label: "Sleep target (hours)", type: "number" }]}
          initial={s} onSave={(v) => store.put("settings", v, SETTINGS_ID, "Edit settings")} />
      </Card>}
      {show("colors") && <Card title="Colours">
        <Form key={colors} fields={[{ key: "background", label: "Background", type: "color" }, { key: "text", label: "Text", type: "color" }, { key: "accent", label: "Accent", type: "color" }]}
          initial={s} saveLabel="Apply" onSave={(v) => store.put("settings", v, SETTINGS_ID, "Change colours")} />
        <Button onClick={() => { const d = templateRecords().find((r) => r.id === SETTINGS_ID)!.data; store.put("settings", { background: d.background, text: d.text, accent: d.accent }, SETTINGS_ID, "Reset colours"); setColors(colors + 1); }}>Reset colours</Button>
      </Card>}
      {show("areas") && <Card title="Areas">
        <Collection type="area" reorder hideable fields={[{ key: "name", label: "Name", required: true }, { key: "color", label: "Ring colour", type: "color" }]} defaults={{ color: "#409cff" }} addLabel="Add area" />
      </Card>}
      {show("sections") && <Card title="Sections">
        <Collection type="section" reorder hideable locked={(i) => LOCKED.includes(i.key)} fields={[{ key: "name", label: "Name", required: true }]} defaults={{ custom: true, key: `c${Date.now().toString(36)}` }} addLabel="Add section" />
      </Card>}
      {show("cards") && <Card title="Home cards">
        <Collection type="card" reorder hideable fields={[{ key: "name", label: "Title", required: true }, { key: "text", label: "Note text (for your own cards)", type: "textarea" }]} addLabel="Add note card" />
      </Card>}
      {show("categories") && <Card title="Categories">
        {(["expense", "income", "business"] as const).map((scope) => <details key={scope}><summary className="btn btn-quiet capitalize">{scope === "expense" ? "Spending" : scope} categories</summary>
          <Collection type="category" reorder hideable items={store.all("category").filter((c) => c.scope === scope)} defaults={{ scope }} fields={[{ key: "name", label: "Name", required: true }]} addLabel="Add category" /></details>)}
      </Card>}
      {show("questions") && <Card title="Review questions">
        <Collection type="question" reorder hideable fields={[{ key: "text", label: "Question", required: true }, { key: "review", label: "Review", type: "select", required: true, options: [["weekly", "Weekly"], ["monthly", "Monthly"]] }]}
          defaults={{ review: "weekly" }} addLabel="Add question" title={(q) => q.text} sub={(q) => (q.review === "weekly" ? "Weekly" : "Monthly")} />
      </Card>}
      {!part && <>
        <Data />
        <Card title="Restore">
          <p className="muted mb-2 text-sm">Brings back built-in areas, sections, home cards, categories and questions you deleted.</p>
          <Button onClick={() => store.batch("Restore built-ins", () => templateRecords().forEach((r) => { const row = store.rows.get(r.id); if (row?.data.deleted) store.put(r.type, { deleted: false, hidden: false }, r.id); }))}>Restore deleted built-ins</Button>
        </Card>
        <Invites />
        <Card title="Account">
          <p>{email}</p>
          <p className="muted text-sm">{sync.state === "error" ? `Sync problem: ${sync.message}` : sync.state === "offline" ? "Offline. Saved on this device." : sync.state === "syncing" ? "Syncing…" : sync.at ? `Synced ${new Date(sync.at).toLocaleTimeString()}` : "Saved on this device."}{pending ? ` ${pending} change${pending === 1 ? "" : "s"} waiting.` : ""}</p>
          <div className="mt-2 flex gap-2"><Button onClick={syncNow}>Sync now</Button>{sync.state === "error" && <Button tone="gold" onClick={signInAgain}>Sign in again</Button>}<Button tone="danger" onClick={signOut}>Sign out</Button></div>
        </Card>
      </>}
    </Page>
  );
}
