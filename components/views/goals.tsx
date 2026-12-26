"use client";
import { useState } from "react";
import { go, useStore, useToday } from "../app";
import { Bar, Button, Card, Empty, Page } from "../ui";
import { Collection, Form, move, type Field } from "../editor";
import { QuickAdd, TaskRow } from "./tasks";
import { fmtDay, fmtMonth, monthOf } from "@/lib/dates";
import { goalStatus, statusText, visibleGoals } from "@/lib/goals";
import { usd } from "@/lib/money";
import type { Item, Store } from "@/lib/store";

export function goalFields(s: Store): Field[] {
  return [
    { key: "title", label: "Goal", required: true },
    { key: "areaId", label: "Area", type: "select", required: true, options: s.all("area").map((a) => [a.id, a.name]) },
    { key: "target", label: "Number to reach", type: "number", hint: "Leave empty until you decide." },
    { key: "unit", label: "Counted in (books, dollars, posts…)" },
    { key: "deadline", label: "Deadline", type: "date" },
    { key: "source", label: "Progress comes from", type: "select", options: [["manual", "I update it"], ["habit", "A habit (days done)"], ["books", "Books finished"], ["savings", "A savings goal"]] },
    { key: "sourceId", label: "Which habit or savings goal", type: "select", options: [...s.all("habit").map((h): [string, string] => [h.id, `Habit: ${h.name}`]), ...s.all("savings").map((v): [string, string] => [v.id, `Savings: ${v.name}`])] },
    { key: "current", label: "Progress so far (if you update it)", type: "number" },
  ];
}
export const TOP_GOALS = 3;
const amount = (g: Item, n: number) => (/dollar|\$|usd/i.test(g.unit ?? "") ? usd(n) : `${n}${g.unit ? ` ${g.unit}` : ""}`);

export function GoalSummary({ g }: { g: Item }) {
  const store = useStore(), day = useToday();
  const st = goalStatus(store, g, day);
  const color = st.status === "behind" ? "#e58b7b" : "var(--accent)";
  return (
    <a href={`#/goals/${g.id}`} className="block border-b border-line py-3 last:border-0">
      <div className="flex justify-between gap-3"><span className="min-w-0 break-words">{g.title}</span><span className="shrink-0 text-sm font-semibold" style={{ color }}>{statusText[st.status]}</span></div>
      {g.target && g.deadline ? <>
        <div className="my-2"><Bar pct={st.pct} color={color} /></div>
        <div className="muted text-sm">{amount(g, st.current)} of {amount(g, Number(g.target))} · by {fmtDay(g.deadline, { month: "short", day: "numeric", year: "numeric" })}</div>
      </> : <div className="muted text-sm">{g.target ? "Set a deadline" : g.deadline ? "Set a number" : "Set a number and a deadline"}</div>}
    </a>
  );
}

function GoalDetail({ g }: { g: Item }) {
  const store = useStore(), day = useToday();
  const [edit, setEdit] = useState(false);
  const tasks = store.all("task").filter((t) => t.goalId === g.id && !t.done).sort((a, b) => String(a.date ?? "9").localeCompare(String(b.date ?? "9")));
  const next = tasks[0];
  const peers = store.all("goal").filter((x) => x.areaId === g.areaId && !x.dropped);
  const at = peers.findIndex((x) => x.id === g.id);
  const topCount = store.all("goal").filter((x) => x.top && !x.dropped).length;
  return (
    <Page title={g.title} sub={store.get(g.areaId)?.name} action={<a className="btn" href="#/goals">All goals</a>}>
      <Card title="Where it stands" action={<Button onClick={() => setEdit(!edit)}>Edit goal</Button>}>
        {edit ? <Form fields={goalFields(store)} initial={g} onCancel={() => setEdit(false)} onSave={(v) => { store.put("goal", { ...v, startOn: g.startOn ?? day }, g.id, "Edit goal"); setEdit(false); }} /> : <GoalSummary g={g} />}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button disabled={!g.top && topCount >= TOP_GOALS} onClick={() => store.put("goal", { top: !g.top }, g.id)}>{g.top ? "Remove from year top 3" : topCount >= TOP_GOALS ? "Year top 3 is full" : "Make year top 3"}</Button>
          {at > 0 && <Button onClick={() => move(store, peers, at, -1)}>Move up</Button>}
          {at >= 0 && at < peers.length - 1 && <Button onClick={() => move(store, peers, at, 1)}>Move down</Button>}
          <Button onClick={() => store.put("goal", { hidden: !g.hidden }, g.id, g.hidden ? "Show goal" : "Hide goal")}>{g.hidden ? "Show" : "Hide"}</Button>
          {g.dropped && <Button onClick={() => store.put("goal", { dropped: false }, g.id)}>Bring back</Button>}
          <Button tone="danger" onClick={() => { store.remove(g.id, "Delete goal"); go("goals"); }}>Delete goal</Button>
        </div>
      </Card>
      <Card title="Monthly milestones">
        <Collection type="milestone" items={store.all("milestone").filter((m) => m.goalId === g.id).sort((a, b) => String(a.month).localeCompare(String(b.month)))}
          fields={[{ key: "title", label: "Milestone", required: true }, { key: "month", label: "Month", type: "month", required: true }]}
          defaults={{ goalId: g.id, month: monthOf(day), done: false }} addLabel="Add milestone" empty="No milestones yet."
          checked={(m) => m.done} onToggle={(m) => store.put("milestone", { done: !m.done }, m.id)}
          sub={(m) => `${fmtMonth(m.month)}${!m.done && m.month < monthOf(day) ? " · Behind" : ""}`} />
      </Card>
      <Card title="Next action">
        {next ? <TaskRow t={next} showDate /> : <Empty>No next action. Add one or this goal will stall.</Empty>}
        {tasks.length > 1 && <details className="mt-2"><summary className="btn btn-quiet">{tasks.length - 1} more</summary>{tasks.slice(1).map((t) => <TaskRow key={t.id} t={t} showDate />)}</details>}
        <QuickAdd extra={{ goalId: g.id }} placeholder="Add an action" />
      </Card>
    </Page>
  );
}

export function GoalsView({ id }: { id: string }) {
  const store = useStore();
  const current = id ? store.get(id) : undefined;
  const [adding, setAdding] = useState(false);
  if (current) return <GoalDetail key={current.id} g={current} />;
  const goals = visibleGoals(store);
  const hidden = store.all("goal").filter((g) => g.hidden && !g.dropped);
  const dropped = store.all("goal").filter((g) => g.dropped);
  const top = goals.filter((g) => g.top);
  const day = new Date();
  return (
    <Page title="Goals" action={<Button tone="gold" onClick={() => setAdding(true)}>Add goal</Button>}>
      {adding && <Card><Form fields={goalFields(store)} initial={{ source: "manual" }} onCancel={() => setAdding(false)} onSave={(v) => { store.put("goal", { ...v, order: goals.length, startOn: day.toLocaleDateString("en-CA") }, undefined, "Add goal"); setAdding(false); }} /></Card>}
      {!!top.length && <Card title="Top 3 for the year">{top.map((g) => <GoalSummary key={g.id} g={g} />)}</Card>}
      {store.all("area").map((a) => {
        const mine = goals.filter((g) => g.areaId === a.id);
        return mine.length ? <Card key={a.id} title={a.name}>{mine.map((g) => <GoalSummary key={g.id} g={g} />)}</Card> : null;
      })}
      {goals.filter((g) => !store.get(g.areaId)).map((g) => <Card key={g.id} title="No area"><GoalSummary g={g} /></Card>)}
      {!goals.length && <Empty>No goals yet.</Empty>}
      {!!hidden.length && <Card title="Hidden">{hidden.map((g) => <GoalSummary key={g.id} g={g} />)}</Card>}
      {!!dropped.length && <Card title="Dropped">{dropped.map((g) => <GoalSummary key={g.id} g={g} />)}</Card>}
    </Page>
  );
}
