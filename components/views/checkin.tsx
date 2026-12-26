"use client";
import { useState } from "react";
import { go, useStore, useToday } from "../app";
import { Button, Card, Page } from "../ui";
import { HabitChecks } from "./habits";
import { TopThree } from "./tasks";
import { addDays } from "@/lib/dates";

export function CheckinView() {
  const store = useStore(), day = useToday();
  const rec = store.get(`day:${day}`);
  const [screen, setScreen] = useState<{ h: string; m: string }>(() => rec?.screenMin != null ? { h: String(Math.floor(rec.screenMin / 60)), m: String(rec.screenMin % 60) } : { h: "", m: "" });
  const save = (patch: Record<string, any>) => store.put("day", { date: day, ...patch }, `day:${day}`, "Check-in");
  const saveScreen = (h: string, m: string) => { setScreen({ h, m }); save({ screenMin: h === "" && m === "" ? null : Number(h || 0) * 60 + Number(m || 0) }); };
  const limit = store.get("settings")?.screenLimit;
  const over = limit && rec?.screenMin != null && rec.screenMin > limit;
  return (
    <Page title="Evening check-in" sub="Two minutes. Then put the phone down.">
      <Card title="1. Finish habits"><HabitChecks day={day} /></Card>
      <Card title="2. Screen time and sleep">
        <p className="muted mb-1 text-sm">Screen time today (iPhone: Settings, then Screen Time)</p>
        <div className="flex gap-2">
          <input className="input w-full" type="number" min={0} max={24} inputMode="numeric" aria-label="Screen time hours" placeholder="Hours" value={screen.h} onChange={(e) => saveScreen(e.target.value, screen.m)} />
          <input className="input w-full" type="number" min={0} max={59} inputMode="numeric" aria-label="Screen time minutes" placeholder="Minutes" value={screen.m} onChange={(e) => saveScreen(screen.h, e.target.value)} />
        </div>
        {limit ? <p className={`mt-1 text-sm ${over ? "text-[#e58b7b]" : "muted"}`}>Limit {Math.floor(limit / 60)}h {limit % 60}m.{over ? " Over." : ""}</p> : <p className="muted mt-1 text-sm">Screen time limit: Needs a target. <a className="underline" href="#/settings">Set it</a></p>}
        <p className="muted mb-1 mt-3 text-sm">Last night</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col"><span className="muted text-xs">Bedtime</span><input className="input" type="time" value={rec?.bed ?? ""} onChange={(e) => save({ bed: e.target.value || null })} /></label>
          <label className="flex flex-col"><span className="muted text-xs">Wake time</span><input className="input" type="time" value={rec?.wake ?? ""} onChange={(e) => save({ wake: e.target.value || null })} /></label>
        </div>
      </Card>
      <Card title="3. Tomorrow's top 3"><TopThree day={addDays(day, 1)} /></Card>
      <Button tone="gold" onClick={() => { save({ checkedIn: true }); go("home"); }}>Done for today</Button>
    </Page>
  );
}
