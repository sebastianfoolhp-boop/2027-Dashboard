"use client";
import { useState } from "react";
import { useStore, useToday } from "../app";
import { Button, Card, Check, Empty, Page, Tabs } from "../ui";
import { Form, type Field } from "../editor";
import { addDays, fmtDay, type Day } from "@/lib/dates";
import { addTask, dropTop, makeTop, saveTask, toggleTask, TOP_LIMIT, topTasks } from "@/lib/plan";
import type { Item, Store } from "@/lib/store";

export function taskFields(s: Store): Field[] {
  return [
    { key: "title", label: "Task", required: true },
    { key: "date", label: "Day", type: "date" },
    { key: "goalId", label: "Goal", type: "select", options: s.all("goal").filter((g) => !g.dropped).map((g) => [g.id, g.title]) },
    { key: "areaId", label: "Area (if no goal)", type: "select", options: s.all("area").map((a) => [a.id, a.name]) },
  ];
}

export function TaskRow({ t, showDate }: { t: Item; showDate?: boolean }) {
  const store = useStore(), day = useToday();
  const [open, setOpen] = useState(false);
  const goal = t.goalId && store.get(t.goalId);
  const sub = [showDate && t.date && fmtDay(t.date, { weekday: "short", month: "short", day: "numeric" }), t.top && "Top 3", t.business && "Business", goal?.title].filter(Boolean).join(" · ");
  if (open) return (
    <div className="py-1">
      <Form fields={taskFields(store)} initial={t} onCancel={() => setOpen(false)} onSave={(v) => { saveTask(store, t, v); setOpen(false); }} />
      <Button tone="danger" onClick={() => store.remove(t.id)}>Delete</Button>
    </div>
  );
  return <Check done={!!t.done} label={t.title} sub={sub} onClick={() => toggleTask(store, t, day)} side={<Button tone="quiet" onClick={() => setOpen(true)}>Edit</Button>} />;
}

export function QuickAdd({ date, extra = {}, placeholder = "Add a task" }: { date?: Day | null; extra?: Record<string, any>; placeholder?: string }) {
  const store = useStore();
  const [title, setTitle] = useState("");
  return (
    <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (title.trim()) addTask(store, { title: title.trim(), date: date ?? null, ...extra }); setTitle(""); }}>
      <input className="input min-w-0 flex-1" aria-label={placeholder} placeholder={placeholder} value={title} onChange={(e) => setTitle(e.target.value)} enterKeyHint="done" />
      <button type="submit" className="btn btn-gold">Add</button>
    </form>
  );
}

/** Three slots, never more. */
export function TopThree({ day, edit = true }: { day: Day; edit?: boolean }) {
  const store = useStore(), now = useToday();
  const [text, setText] = useState("");
  const top = topTasks(store, day);
  const open = store.all("task").filter((t) => !t.done && !t.top && (!t.date || t.date <= day));
  return (
    <div>
      {!top.length && <Empty>Nothing picked yet.</Empty>}
      {top.map((t) => <Check key={t.id} done={!!t.done} label={t.title} sub={store.get(t.goalId)?.title} onClick={() => toggleTask(store, t, now)}
        side={edit ? <Button tone="quiet" onClick={() => dropTop(store, t)}>Remove</Button> : undefined} />)}
      {edit && top.length < TOP_LIMIT && (
        <div className="mt-3 flex flex-col gap-2">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) makeTop(store, day, text.trim()); setText(""); }}>
            <input className="input min-w-0 flex-1" aria-label="New priority" placeholder={`Priority ${top.length + 1} of ${TOP_LIMIT}`} value={text} onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="btn btn-gold">Add</button>
          </form>
          {!!open.length && (
            <select className="input" aria-label="Pick from your tasks" value="" onChange={(e) => { const t = store.get(e.target.value); if (t) makeTop(store, day, t); }}>
              <option value="">Or pick from your tasks</option>
              {open.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          )}
        </div>
      )}
    </div>
  );
}

export function TasksView() {
  const store = useStore(), day = useToday();
  const [tab, setTab] = useState<"today" | "upcoming" | "done">("today");
  const all = store.all("task");
  const overdue = all.filter((t) => !t.done && t.date && t.date < day);
  const todays = all.filter((t) => t.date === day);
  const upcoming = all.filter((t) => !t.done && (!t.date || t.date > day)).sort((a, b) => String(a.date ?? "9").localeCompare(String(b.date ?? "9")));
  const done = all.filter((t) => t.done).sort((a, b) => String(b.doneOn).localeCompare(String(a.doneOn))).slice(0, 50);
  return (
    <Page title="Tasks">
      <Tabs value={tab} onChange={setTab} options={[["today", "Today"], ["upcoming", "Upcoming"], ["done", "Done"]]} />
      {tab === "today" && <>
        {!!overdue.length && <Card title="Late" action={<Button onClick={() => store.batch("Move to today", () => overdue.forEach((t) => saveTask(store, t, { date: day })))}>Move all to today</Button>}>
          {overdue.map((t) => <TaskRow key={t.id} t={t} showDate />)}</Card>}
        <Card title="Today">{!todays.length && <Empty>Nothing planned for today.</Empty>}{todays.map((t) => <TaskRow key={t.id} t={t} />)}<QuickAdd date={day} /></Card>
      </>}
      {tab === "upcoming" && <Card title="Upcoming">{!upcoming.length && <Empty>Nothing coming up.</Empty>}{upcoming.map((t) => <TaskRow key={t.id} t={t} showDate />)}<QuickAdd date={addDays(day, 1)} placeholder="Add for tomorrow" /></Card>}
      {tab === "done" && <Card title="Done">{!done.length && <Empty>Nothing finished yet.</Empty>}{done.map((t) => <TaskRow key={t.id} t={t} showDate />)}</Card>}
    </Page>
  );
}
