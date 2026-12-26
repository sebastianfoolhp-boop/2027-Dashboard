"use client";
import { useState } from "react";
import { useStore, useToday } from "../app";
import { Button, Card, Empty, Page, Tabs } from "../ui";
import { Collection, type Field } from "../editor";
import { TopThree, TaskRow, QuickAdd } from "./tasks";
import { agenda } from "@/lib/agenda";
import { addDays, fmtDay, weekStart, type Day } from "@/lib/dates";
import { tasksFor } from "@/lib/plan";

export const eventFields: Field[] = [
  { key: "title", label: "Event", required: true }, { key: "date", label: "Day", type: "date", required: true },
  { key: "time", label: "Starts (leave empty for all day)", type: "time" }, { key: "endTime", label: "Ends", type: "time" },
];

export function AgendaList({ day }: { day: Day }) {
  const store = useStore();
  const items = agenda(store, day);
  if (!items.length) return <Empty>Nothing on the calendar.</Empty>;
  return <ul>{items.map((e) => (
    <li key={e.id} className="flex gap-3 border-b border-line py-2 last:border-0">
      <span className="muted w-32 shrink-0 text-sm tabular-nums">{e.time}</span>
      <span className="min-w-0 flex-1 break-words">{e.title}{e.from === "Outlook" && <span className="muted text-xs"> · Outlook</span>}</span>
    </li>
  ))}</ul>;
}

export function CalendarView() {
  const store = useStore(), now = useToday();
  const [mode, setMode] = useState<"day" | "week">("day");
  const [picked, setDay] = useState<Day | null>(null);
  const day = picked ?? now;
  const step = mode === "day" ? 1 : 7;
  const days = mode === "day" ? [day] : Array.from({ length: 7 }, (_, i) => addDays(weekStart(day), i));
  const mine = store.all("event").filter((e) => days.includes(e.date));
  const last = store.meta.outlook?.at;
  return (
    <Page title="Calendar" sub={last ? `Outlook updated ${new Date(last).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}` : "Add events here, or connect Outlook in Settings."}>
      <Tabs value={mode} onChange={setMode} options={[["day", "Day"], ["week", "Week"]]} />
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => setDay(addDays(day, -step))}>Earlier</Button>
        <Button className="flex-1" onClick={() => setDay(null)}>Today</Button>
        <Button className="flex-1" onClick={() => setDay(addDays(day, step))}>Later</Button>
      </div>
      {days.map((d) => <Card key={d} title={fmtDay(d, { weekday: "long", month: "long", day: "numeric" })} note={d === now ? "Today" : undefined}><AgendaList day={d} /></Card>)}
      <Card title="Events you added"><Collection type="event" fields={eventFields} items={mine} defaults={{ date: day }} addLabel="Add event" empty="None in this range." sub={(e) => `${fmtDay(e.date)} ${e.time ?? ""}`} /></Card>
    </Page>
  );
}

export function PlanView() {
  const store = useStore(), day = useToday();
  const rest = tasksFor(store, day).filter((t) => !t.top);
  return (
    <Page title="Plan" sub={fmtDay(day, { weekday: "long", month: "long", day: "numeric" })}>
      <Card title="Top 3 today"><TopThree day={day} /></Card>
      <Card title="Calendar" action={<a className="btn btn-quiet" href="#/calendar">Week view</a>}><AgendaList day={day} /></Card>
      <Card title="Other tasks" action={<a className="btn btn-quiet" href="#/tasks">All tasks</a>}>
        {!rest.length && <Empty>No other tasks today.</Empty>}{rest.map((t) => <TaskRow key={t.id} t={t} />)}<QuickAdd date={day} />
      </Card>
      <Card title="Top 3 tomorrow"><TopThree day={addDays(day, 1)} /></Card>
    </Page>
  );
}
