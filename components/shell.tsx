"use client";
import { useEffect, useState } from "react";
import { go, useApp, useRoute, useStore, useToday } from "./app";
import { Page } from "./ui";
import { HomeView, partOfDay } from "./views/home";
import { CalendarView, PlanView } from "./views/calendar";
import { TasksView } from "./views/tasks";
import { GoalsView } from "./views/goals";
import { HabitsView } from "./views/habits";
import { CheckinView } from "./views/checkin";
import { ReviewView } from "./views/review";
import { Bucket, Business, Custom, Learning, Money, Reading, Sleep, Travel, Vision, Workouts } from "./views/sections";
import { SettingsView } from "./views/settings";
import { Setup } from "./views/setup";
import { SETTINGS_ID } from "@/lib/template";

const ICONS: Record<string, string> = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", plan: "M5 6h14v14H5zM5 10h14M9 3v5M15 3v5", goals: "M6 21V4h11l-2 4 2 4H6",
  habits: "M5 12l4 4L19 6M4 20h16", all: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
};

function Toast() {
  const store = useStore();
  const label = store.undoLabel;
  const [shown, setShown] = useState<string>();
  const actions = store.actions;
  const [start] = useState(actions);
  useEffect(() => {
    if (actions === start || !store.undoLabel) return;
    setShown(store.undoLabel);
    const t = setTimeout(() => setShown(undefined), 6000);
    return () => clearTimeout(t);
  }, [actions, start, store]);
  if (!shown || !label) return null;
  return <div className="toast" role="status"><span>{shown}</span><button type="button" onClick={() => { store.undo(); setShown(undefined); }}>Undo</button></div>;
}

export function Shell() {
  const store = useStore(), day = useToday();
  const { sync } = useApp();
  const route = useRoute();
  const settings = store.get(SETTINGS_ID);
  // remembered on this device
  const [menu, setMenu] = useState(() => localStorage.getItem("2027.menu") !== "off");
  const toggleMenu = (on: boolean) => { localStorage.setItem("2027.menu", on ? "on" : "off"); setMenu(on); };
  const sections = store.all("section").filter((s) => !s.hidden);
  const setupDone = settings?.setupDone;

  useEffect(() => {
    const root = document.documentElement.style;
    if (settings?.background) root.setProperty("--bg", settings.background);
    if (settings?.text) root.setProperty("--text", settings.text);
    if (settings?.accent) root.setProperty("--accent", settings.accent);
  }, [settings?.background, settings?.text, settings?.accent]);

  // once each evening, open the check-in
  useEffect(() => {
    if (!setupDone || partOfDay() !== "evening" || store.meta.offered === day || store.get(`day:${day}`)?.checkedIn) return;
    store.setMeta("offered", day);
    if (route.name === "home") go("checkin");
  }, [setupDone, day, store, route.name]);

  if (!settings) return <p className="p-8">Loading…</p>;
  if (!setupDone) return <><Setup /><Toast /></>;

  const tabName = (key: string, fallback: string) => sections.find((s) => s.key === key)?.name ?? fallback;
  const tabs = [["home", tabName("home", "Home")], ["plan", "Plan"], ["goals", tabName("goals", "Goals")], ["habits", tabName("habits", "Habits")], ["all", "All"]]
    .filter(([k]) => k === "home" || k === "plan" || k === "all" || sections.some((s) => s.key === k));
  const custom = sections.find((s) => s.custom && s.key === route.name);
  const views: Record<string, () => React.ReactNode> = {
    home: () => <HomeView />, plan: () => <PlanView />, tasks: () => <TasksView />, calendar: () => <CalendarView />,
    goals: () => <GoalsView id={route.arg} />, habits: () => <HabitsView />, checkin: () => <CheckinView />, review: () => <ReviewView />,
    workouts: () => <Workouts />, sleep: () => <Sleep />, business: () => <Business />, money: () => <Money />, reading: () => <Reading />,
    learning: () => <Learning />, travel: () => <Travel />, vision: () => <Vision />, bucket: () => <Bucket />,
    settings: () => <SettingsView part={route.arg} query={route.query} />,
    all: () => (
      <Page title="All">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {sections.map((s) => <a key={s.id} className="card tile" href={`#/${s.key}`}>{s.name}</a>)}
          <a className="card tile" href="#/plan">Plan</a>
          <a className="card tile" href="#/checkin">Check-in</a>
        </div>
      </Page>
    ),
  };
  const view = custom ? () => <Custom sectionKey={custom.key} name={custom.name} /> : views[route.name] ?? views.home;
  const current = (key: string) => (route.name === key ? "page" as const : undefined);
  const status = sync.state === "offline" ? "Offline. Saved here." : sync.state === "error" ? "Sync problem. See Settings." : sync.state === "syncing" ? "Syncing…" : "Saved";
  return (
    <>
      {menu ? (
        <nav className="sidebar" aria-label="Sections">
          <p className="px-3 pb-2 text-2xl font-bold">2027</p>
          {[...tabs, ...sections.filter((s) => s.key === "settings").map((s) => [s.key, s.name])].map(([k, name]) => <a key={k} href={`#/${k}`} aria-current={current(k)}>{name}</a>)}
          <button type="button" className="mt-auto" onClick={() => toggleMenu(false)}>Hide menu</button>
          <p className="muted px-3 text-xs">{status}</p>
        </nav>
      ) : <button type="button" className="show-menu" onClick={() => toggleMenu(true)}>Show menu</button>}
      <main className={`main ${menu ? "" : "wide"}`}>
        {sync.state === "offline" || sync.state === "error" ? <p className="muted mb-2 text-center text-xs md:hidden" role="status">{status}</p> : null}
        <div key={route.name + route.arg}>{view()}</div>
      </main>
      <nav className="tabbar" aria-label="Main">
        {tabs.map(([k, name]) => (
          <a key={k} href={`#/${k}`} aria-current={current(k)}>
            <svg viewBox="0 0 24 24" width="25" height="25" aria-hidden><path d={ICONS[k]} fill={route.name === k && (k === "home" || k === "all") ? "currentColor" : "none"} stroke="currentColor" strokeWidth={route.name === k ? 2.3 : 1.7} strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{name}</span>
          </a>
        ))}
      </nav>
      <Toast />
    </>
  );
}
