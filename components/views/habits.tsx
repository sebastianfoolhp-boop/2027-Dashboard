"use client";
import { useState } from "react";
import { useStore, useToday } from "../app";
import { Button, Card, Check, Empty, Page } from "../ui";
import { Collection, type Field } from "../editor";
import { addDays, fmtDay, fmtMonth, monthOf, type Day } from "@/lib/dates";
import { count, doneDays, excusedDays, freqText, isDone, plannedOn, setDone, stats, statusLine, weekProgress } from "@/lib/habits";
import type { Item, Store } from "@/lib/store";

export const habitFields = (s: Store): Field[] => [
  { key: "name", label: "Habit", required: true },
  { key: "areaId", label: "Area", type: "select", required: true, options: s.all("area").map((a) => [a.id, a.name]) },
  { key: "freq", label: "How often", type: "freq" },
];

/** Habits to show for a day: due ones, plus weekly ones you may still do, plus anything done. */
export function habitsFor(s: Store, day: Day): Item[] {
  return s.all("habit").filter((h) => !h.hidden && (!h.freq || h.freq.kind !== "weekdays" || plannedOn(h, doneDays(s, h.id), day) || isDone(s, h.id, day)));
}

export function HabitChecks({ day }: { day: Day }) {
  const store = useStore();
  const list = habitsFor(store, day);
  const excused = excusedDays(store);
  if (!list.length) return <Empty>No habits due. <a className="underline" href="#/habits">Add one</a>.</Empty>;
  return <>{list.map((h) => {
    const st = stats(h, doneDays(store, h.id), excused, day);
    return <Check key={h.id} done={isDone(store, h.id, day)} label={h.name} onClick={() => setDone(store, h.id, day, !isDone(store, h.id, day))}
      sub={h.freq ? `${freqText(h.freq)} · streak ${count(st.streak, st.unit)} · best ${st.best} · 30 days ${st.rate}%` : "Needs a target"} />;
  })}</>;
}

export function HabitsView() {
  const store = useStore(), today = useToday();
  const [offset, setOffset] = useState(0);
  const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + offset, 1);
  const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const days: Day[] = [];
  for (let k = `${month}-01`; monthOf(k) === month; k = addDays(k, 1)) days.push(k);
  const habits = store.all("habit").filter((h) => !h.hidden);
  const excused = excusedDays(store);
  return (
    <Page title="Habits" sub="Tap a day when you did it.">
      <Card title="Today"><HabitChecks day={today} /></Card>
      <Card title={fmtMonth(month)} action={<span className="flex gap-1"><Button onClick={() => setOffset(offset - 1)}>Earlier</Button><Button disabled={offset >= 0} onClick={() => setOffset(offset + 1)}>Later</Button></span>}>
        {!habits.length ? <Empty>No habits yet.</Empty> : habits.map((h) => {
          const done = doneDays(store, h.id);
          return (
            <div key={h.id} className="border-b border-line py-3 last:border-0">
              <div className="mb-2">{h.name}</div>
              <div className="month" role="group" aria-label={`${h.name}, ${fmtMonth(month)}`}>
                {days.map((k) => (
                  <button key={k} type="button" disabled={k > today} aria-pressed={done.has(k)} aria-label={`${h.name}, ${fmtDay(k)}`}
                    className={`cell ${done.has(k) ? "on" : ""} ${k === today ? "now" : ""} ${excused.has(k) ? "skip" : ""}`} onClick={() => setDone(store, h.id, k, !done.has(k))}>{Number(k.slice(8))}</button>
                ))}
              </div>
            </div>
          );
        })}
      </Card>
      {!!habits.length && <Card title="How it's going">{habits.map((h) => {
        const done = doneDays(store, h.id), st = stats(h, done, excused, today), p = weekProgress(h, done, today);
        return (
          <div key={h.id} className="border-b border-line py-3 last:border-0">
            <div>{p ? statusLine(h.name, p) : `${h.name}: Needs a target.`}</div>
            {h.freq && <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
              {[["Streak", count(st.streak, st.unit)], ["Best", count(st.best, st.unit)], ["30 days", `${st.rate}%`]].map(([k, v]) => <div key={k} className="rounded-xl bg-line p-2"><dt className="muted text-xs">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
            </dl>}
          </div>
        );
      })}</Card>}
      <Card title="Your habits">
        <Collection type="habit" fields={habitFields(store)} addLabel="Add habit" empty="No habits yet." reorder hideable
          defaults={{ createdOn: today }} sub={(h) => `${store.get(h.areaId)?.name ?? "No area"} · ${freqText(h.freq)}`} />
      </Card>
    </Page>
  );
}
