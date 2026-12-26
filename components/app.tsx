"use client";
import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { today, type Day } from "@/lib/dates";
import type { Store } from "@/lib/store";

export type SyncState = { state: "idle" | "syncing" | "offline" | "error"; at?: number; message?: string };
export type App = { store: Store; sync: SyncState; syncNow: () => Promise<void>; signOut: () => Promise<void>; signInAgain: () => void; email: string };
export const AppContext = createContext<App>(null!);
export const useApp = () => useContext(AppContext);
/** Re-renders when any record changes. */
export function useStore() {
  const { store } = useApp();
  useSyncExternalStore(store.subscribe, () => store.version, () => 0);
  return store;
}
/** Today's date, updated at midnight and after a time zone change. */
export function useToday(): Day {
  const [day, setDay] = useState(today);
  useEffect(() => {
    const check = () => setDay(today());
    const id = setInterval(check, 20_000);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", check); };
  }, []);
  return day;
}
export const go = (path: string) => { location.hash = "#/" + path; };
export function useRoute() {
  const read = () => location.hash.replace(/^#\/?/, "") || "home";
  const [route, setRoute] = useState("home");
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0); };
    setRoute(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const [name, ...rest] = route.split("?")[0].split("/");
  return { name: name || "home", arg: rest.join("/"), query: new URLSearchParams(route.split("?")[1] ?? "") };
}
