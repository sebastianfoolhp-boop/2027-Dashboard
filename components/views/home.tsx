"use client";
import { useState } from "react";
import { useStore, useToday } from "../app";
import { Card, Empty, Ring } from "../ui";
import { QuickAdd, TaskRow, TopThree } from "./tasks";
import { topTasks } from "@/lib/plan";
import { HabitChecks } from "./habits";
import { AgendaList } from "./calendar";
import { GoalSummary } from "./goals";
import { addDays, diffDays, fmtDay, weekday, weekStart } from "@/lib/dates";
import { sortDates } from "@/lib/agenda";
import { visibleGoals } from "@/lib/goals";
import { areaScore, type Line } from "@/lib/scores";

export type Part = "morning" | "midday" | "evening";
export const partOfDay = (h = new Date().getHours()): Part => (h >= 17 || h < 3 ? "evening" : h >= 11 ? "midday" : "morning");

function Collage() {
  const store = useStore(), day = useToday();
  const photos = store.all("photo").filter((p) => !p.hidden && p.photo).slice(0, 5);
  const name = store.get("settings")?.name;
  const part = partOfDay();
  return (
    <section className="card !p-0 overflow-hidden">
      {photos.length ? (
        <div className={`collage n${photos.length}`}>{photos.map((p) => <img key={p.id} src={p.photo} alt={p.caption ?? ""} />)}</div>
      ) : <div className="aurora"><a href="#/vision" className="btn glass-pill">Add your photos</a></div>}
      <div className="px-5 py-4">
        <p className="muted text-xs uppercase tracking-widest">{fmtDay(day, { weekday: "long", month: "long", day: "numeric" })}</p>
        <h1 className="text-3xl">Good {part === "morning" ? "morning" : part === "midday" ? "afternoon" : "evening"}{name ? `, ${name}` : ""}</h1>
      </div>
    </section>
  );
}

function Rings() {
  const store = useStore(), day = useToday();
  const [open, setOpen] = useState<string | null>(null);
  const areas = store.all("area").filter((a) => !a.hidden);
  const picked = areas.find((a) => a.id === open);
  const sc = picked && areaScore(store, picked.id, day);
  const row = (l: Line) => <li key={l.id} className="flex justify-between gap-3 py-1"><span>{l.done ? "✓" : "○"} {l.label}</span><span className="muted text-sm">{l.why}</span></li>;
  return (
    <Card>
      <div className="flex flex-wrap justify-around gap-2">
        {areas.map((a) => {
          const s = areaScore(store, a.id, day);
          return (
            <button key={a.id} type="button" className="flex w-24 flex-col items-center rounded-2xl py-1" aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? null : a.id)}>
              <Ring value={s.score} color={a.color} size={76} label={`${a.name}: ${s.score === null ? "Nothing planned" : s.score + "%"}`} />
              <span className="mt-1 text-sm">{a.name}</span>
              {s.score === null && <span className="muted text-center text-[11px] leading-tight">Nothing planned</span>}
            </button>
          );
        })}
      </div>
      {picked && sc && (
        <div className="mt-3 border-t border-line pt-3">
          <h3 className="text-lg">{picked.name}</h3>
          <p>{sc.score === null ? "Nothing planned today." : `${sc.done} of ${sc.planned} planned actions done = ${sc.score}%.`}</p>
          <ul>{sc.lines.map(row)}</ul>
          {!!sc.extra.length && <><p className="muted mt-2 text-sm">Extra, not counted:</p><ul className="opacity-70">{sc.extra.map(row)}</ul></>}
          <p className="muted mt-2 text-xs">Planned means: habits due today, tasks dated today before today began, and top 3 picked before noon.</p>
        </div>
      )}
    </Card>
  );
}

/** Priorities first, then everything else due, with a box to add more. */
function Today({ title, part }: { title: string; part: Part }) {
  const store = useStore(), day = useToday();
  const [change, setChange] = useState(false);
  const rest = store.all("task").filter((t) => !t.top && (t.date === day || (!t.done && t.date && t.date < day)));
  const picking = change || part === "morning" || !topTasks(store, day).length;
  return (
    <Card title={title} lit={part !== "evening"} note={part === "morning" ? "Plan your day" : part === "midday" ? "Focus" : undefined}
      action={part !== "morning" ? <button type="button" className="btn btn-quiet" onClick={() => setChange(!change)}>{change ? "Done" : "Change"}</button> : undefined}>
      <TopThree day={day} edit={picking} />
      <h3 className="muted mt-4 text-sm">Also today</h3>
      {rest.map((t) => <TaskRow key={t.id} t={t} showDate={t.date < day} />)}
      <QuickAdd date={day} />
    </Card>
  );
}

function GoalsCard() {
  const store = useStore(), day = useToday();
  const goals = visibleGoals(store).sort((a, b) => Number(!!b.top) - Number(!!a.top));
  const dates = sortDates(store.all("date")).filter((d) => !d.hidden && (!d.date || (d.end || d.date) >= day));
  return (
    <Card title="Goals and countdowns" action={<a className="btn btn-quiet" href="#/goals">All goals</a>}>
      {goals.filter((g) => g.top).concat(goals.filter((g) => !g.top)).slice(0, 3).map((g) => <GoalSummary key={g.id} g={g} />)}
      {!goals.length && <Empty>No goals yet.</Empty>}
      <ul className="mt-2">
        {dates.filter((d) => d.date).slice(0, 3).map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-3 border-t border-line py-2">
            <span className="min-w-0"><span className="block">{d.title}</span>{d.note && <span className="muted text-sm">{d.note}</span>}</span>
            {d.date ? <span className="shrink-0 text-right"><b className="font-serif text-2xl text-gold">{d.date <= day ? "Now" : diffDays(day, d.date)}</b>{d.date > day && <span className="muted text-sm"> days</span>}</span>
              : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function HomeView() {
  const store = useStore(), day = useToday();
  const part = partOfDay();
  const checkedIn = store.get(`day:${day}`)?.checkedIn;
  const sunday = weekday(day) === 7;
  const reviewDue = sunday && !store.get(`review:weekly:${weekStart(day)}`)?.done;
  const monthlyDue = sunday && Number(day.slice(8)) <= 7 && !store.get(`review:monthly:${addDays(day, -Number(day.slice(8))).slice(0, 7)}`)?.done;
  const cards = store.all("card").filter((c) => !c.hidden);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      {(reviewDue || monthlyDue) && <a href="#/review" className="card lit flex items-center justify-between"><span>{monthlyDue ? "Weekly and monthly review due." : "Sunday review due."}</span><span className="btn btn-gold">Start</span></a>}
      {part === "evening" && !checkedIn && <a href="#/checkin" className="card lit flex items-center justify-between gap-3"><span>Evening check-in. 2 minutes.</span><span className="btn btn-gold">Start</span></a>}
      {cards.map((c) => {
        switch (c.key) {
          case "collage": return <Collage key={c.id} />;
          case "rings": return <Rings key={c.id} />;
          case "top3": return <Today key={c.id} title={c.name} part={part} />;
          case "habits": return <Card key={c.id} title={c.name} lit={part === "evening" && !checkedIn} action={<a className="btn btn-quiet" href="#/checkin">Check-in</a>}><HabitChecks day={day} /></Card>;
          case "calendar": return <Card key={c.id} title={c.name} lit={part === "morning"} action={<a className="btn btn-quiet" href="#/calendar">Open</a>}><AgendaList day={day} /></Card>;
          case "goals": return <GoalsCard key={c.id} />;
          default: return <Card key={c.id} title={c.name}><p className="whitespace-pre-wrap">{c.text}</p></Card>;
        }
      })}
    </div>
  );
}
