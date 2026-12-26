import type { Day } from "./dates";
import { doneDays, freqText, plannedOn } from "./habits";
import type { Item, Store } from "./store";

export type Line = { id: string; label: string; done: boolean; why: string };
export type Score = { score: number | null; done: number; planned: number; lines: Line[]; extra: Line[] };

export const taskArea = (s: Store, t: Item): string | undefined => (t.goalId && s.get(t.goalId)?.areaId) || t.areaId;

/** A task counts only if it was on the plan before the day began, or was made a top 3 before noon.
 *  Stored as dates, not clock times, so travelling between time zones cannot change the answer. */
export const taskPlanned = (t: Item, day: Day) => (!!t.plannedDay && t.plannedDay < day) || (!!t.top && !!t.topEarly);

export function areaScore(s: Store, areaId: string, day: Day): Score {
  const lines: Line[] = [], extra: Line[] = [];
  for (const h of s.all("habit")) {
    if (h.hidden || h.areaId !== areaId) continue;
    const done = doneDays(s, h.id);
    if (plannedOn(h, done, day)) lines.push({ id: h.id, label: h.name, done: done.has(day), why: `Habit, ${freqText(h.freq)}` });
    else if (done.has(day)) extra.push({ id: h.id, label: h.name, done: true, why: "Habit not scheduled today" });
  }
  for (const t of s.all("task")) {
    if (t.date !== day || taskArea(s, t) !== areaId) continue;
    const line = { id: t.id, label: t.title, done: !!t.done, why: t.top ? "Top 3 task" : "Planned task" };
    if (taskPlanned(t, day)) lines.push(line);
    else extra.push({ ...line, why: "Added today" });
  }
  const done = lines.filter((l) => l.done).length;
  return { score: lines.length ? Math.round((done / lines.length) * 100) : null, done, planned: lines.length, lines, extra };
}
