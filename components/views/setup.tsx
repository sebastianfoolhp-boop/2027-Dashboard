"use client";
import { useState } from "react";
import { useStore, useToday } from "../app";
import { Button, Card, Page } from "../ui";
import { Collection, FreqInput, cleanFreq } from "../editor";
import { goalFields } from "./goals";
import { habitFields } from "./habits";
import { Data } from "./settings";
import { SETTINGS_ID } from "@/lib/template";

/** First launch. Every number and frequency comes from you; nothing is filled in for you. */
export function Setup() {
  const store = useStore(), day = useToday();
  const [step, setStep] = useState(0);
  const goals = store.all("goal"), habits = store.all("habit");
  const finish = () => store.put("settings", { setupDone: true }, SETTINGS_ID, "Finish setup");
  const titles = ["Start", "Your goals", "Your habits"];
  return (
    <div className="mx-auto max-w-2xl p-4 pb-24 pt-[calc(env(safe-area-inset-top)+1rem)]">
      <Page title="2027" sub={`Step ${step + 1} of 3: ${titles[step]}. Be productive, not busy.`}>
        {step === 0 && <>
          <Card title="Your name">
            <input className="input w-full" aria-label="Your name" placeholder="First name" defaultValue={store.get(SETTINGS_ID)?.name ?? ""} onBlur={(e) => store.put("settings", { name: e.target.value.trim() }, SETTINGS_ID)} />
          </Card>
          <p className="muted">Have a setup or backup file? Import it now. Otherwise press Next.</p>
          <Data />
        </>}
        {step === 1 && <>
          <p className="muted">Give each goal a number and a deadline. Leave one empty and it will say “Needs a target”.</p>
          {goals.map((g) => (
            <Card key={g.id} title={g.title} note={store.get(g.areaId)?.name}>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col"><span className="muted text-xs">Number</span><input className="input" type="number" inputMode="decimal" defaultValue={g.target ?? ""} onBlur={(e) => store.put("goal", { target: e.target.value === "" ? null : Number(e.target.value), startOn: g.startOn ?? day }, g.id)} /></label>
                <label className="flex flex-col"><span className="muted text-xs">Counted in</span><input className="input" defaultValue={g.unit ?? ""} placeholder="books, posts…" onBlur={(e) => store.put("goal", { unit: e.target.value.trim() }, g.id)} /></label>
                <label className="col-span-2 flex flex-col"><span className="muted text-xs">Deadline</span><input className="input" type="date" defaultValue={g.deadline ?? ""} onChange={(e) => store.put("goal", { deadline: e.target.value || null, startOn: g.startOn ?? day }, g.id)} /></label>
              </div>
            </Card>
          ))}
          <Card title="Add or change goals"><Collection type="goal" fields={goalFields(store)} addLabel="Add goal" empty="No goals yet." defaults={{ startOn: day, source: "manual" }} sub={(g) => store.get(g.areaId)?.name} /></Card>
        </>}
        {step === 2 && <>
          <p className="muted">How often will you do each habit?</p>
          {habits.map((h) => <Card key={h.id} title={h.name}><FreqInput value={h.freq} onChange={(freq) => store.put("habit", { freq }, h.id)} /></Card>)}
          <Card title="Add or change habits"><Collection type="habit" fields={habitFields(store)} addLabel="Add habit" empty="No habits yet." defaults={{ createdOn: day }} /></Card>
        </>}
        <div className="flex gap-2">
          {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
          <Button tone="gold" className="flex-1" onClick={() => {
            if (step === 2) { store.batch("Finish setup", () => { store.all("habit").forEach((h) => store.put("habit", { freq: cleanFreq(h.freq) }, h.id)); finish(); }); location.hash = "#/home"; }
            else { setStep(step + 1); window.scrollTo(0, 0); }
          }}>{step === 2 ? "Finish" : "Next"}</Button>
        </div>
      </Page>
    </div>
  );
}
