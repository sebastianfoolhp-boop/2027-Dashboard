import { addDays, diffDays, weekStart, weekday, type Day } from "./dates";
import type { Item, Store } from "./store";

export type Freq = { kind: "daily" } | { kind: "weekdays"; days: number[] } | { kind: "weekly"; times: number };

export const logId = (habitId: string, day: Day) => `hl:${habitId}:${day}`;
export const isDone = (s: Store, habitId: string, day: Day) => !!s.get(logId(habitId, day))?.done;
export const setDone = (s: Store, habitId: string, day: Day, done: boolean) =>
  s.put("habitlog", { habitId, date: day, done }, logId(habitId, day), done ? "Habit done" : "Habit unchecked");

export const doneDays = (s: Store, habitId: string): Set<Day> =>
  new Set(s.all("habitlog").filter((l) => l.habitId === habitId && l.done).map((l) => l.date));
export const excusedDays = (s: Store): Set<Day> => new Set(s.all("skip").map((x) => x.date));

export const count = (n: number, unit: "days" | "weeks") => `${n} ${n === 1 ? unit.slice(0, -1) : unit}`;

export function freqText(f?: Freq | null) {
  if (!f) return "Needs a target";
  if (f.kind === "daily") return "Every day";
  if (f.kind === "weekly") return `${f.times}× a week`;
  return f.days.map((d) => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][d - 1]).join(" ");
}

const scheduled = (f: Freq, day: Day) => f.kind !== "weekdays" || f.days.includes(weekday(day));
const startOf = (h: Item, done: Set<Day>, today: Day): Day => [h.createdOn ?? today, ...done].sort()[0];
const weekCount = (done: Set<Day>, monday: Day) => Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => done.has(d)).length;

export type Stats = { streak: number; best: number; rate: number; unit: "days" | "weeks" };

export function stats(h: Item, done: Set<Day>, excused: Set<Day>, today: Day): Stats {
  const f: Freq | null = h.freq ?? null;
  const empty: Stats = { streak: 0, best: 0, rate: 0, unit: f?.kind === "weekly" ? "weeks" : "days" };
  if (!f) return empty;
  const start = startOf(h, done, today);
  let run = 0, best = 0;
  if (f.kind === "weekly") {
    const thisWeek = weekStart(today);
    for (let w = weekStart(start); w <= thisWeek; w = addDays(w, 7)) {
      if (weekCount(done, w) >= f.times) run++;
      else {
        // a week still running, a partial first week, or a week with a lost travel day does not break it
        const partial = w < start;
        const travel = Array.from({ length: 7 }, (_, i) => addDays(w, i)).some((d) => excused.has(d));
        if (w !== thisWeek && !partial && !travel) run = 0;
      }
      best = Math.max(best, run);
    }
  } else {
    for (let d = start; d <= today; d = addDays(d, 1)) {
      if (done.has(d)) { if (scheduled(f, d)) run++; }
      else if (scheduled(f, d) && d !== today && !excused.has(d)) run = 0;
      best = Math.max(best, run);
    }
  }
  // 30-day consistency, counting only days since the habit started
  const from = [addDays(today, -29), start].sort()[1];
  let hit = 0, due = 0;
  if (f.kind === "weekly") {
    for (let d = from; d <= today; d = addDays(d, 1)) if (done.has(d)) hit++;
    due = Math.max(f.times, Math.round(((diffDays(from, today) + 1) * f.times) / 7));
  } else {
    for (let d = from; d <= today; d = addDays(d, 1)) {
      if (!scheduled(f, d) || (!done.has(d) && (excused.has(d) || d === today))) continue;
      due++; if (done.has(d)) hit++;
    }
  }
  return { ...empty, streak: run, best, rate: due ? Math.min(100, Math.round((hit / due) * 100)) : 0 };
}

/** Is this habit part of the plan for this day? */
export function plannedOn(h: Item, done: Set<Day>, day: Day): boolean {
  const f: Freq | null = h.freq ?? null;
  if (!f || (h.createdOn && h.createdOn > day && !done.has(day))) return false;
  if (f.kind !== "weekly") return scheduled(f, day);
  if (done.has(day)) return true;
  const monday = weekStart(day);
  let before = 0;
  for (let d = monday; d < day; d = addDays(d, 1)) if (done.has(d)) before++;
  return f.times - before >= 8 - weekday(day); // only "must do today"
}

/** This week so far, for blunt status lines. */
export function weekProgress(h: Item, done: Set<Day>, today: Day) {
  const f: Freq | null = h.freq ?? null;
  if (!f) return null;
  const monday = weekStart(today);
  const target = f.kind === "weekly" ? f.times : f.kind === "daily" ? 7 : f.days.length;
  const got = weekCount(done, monday);
  let expected = 0; // what should be done by end of yesterday
  if (f.kind === "weekly") expected = Math.max(0, f.times - (8 - weekday(today)));
  else for (let d = monday; d < today; d = addDays(d, 1)) if (scheduled(f, d) && (!h.createdOn || d >= h.createdOn)) expected++;
  return { got, target, behind: got < expected };
}
export const statusLine = (name: string, p: { got: number; target: number; behind: boolean }) =>
  `${name}: ${p.got} of ${p.target} days. ${p.got >= p.target ? "Done." : p.behind ? "Behind." : "On track."}`;
