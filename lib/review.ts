import { addDays, monthOf, weekStart, weekday, type Day } from "./dates";
import { doneDays } from "./habits";
import { goalStatus } from "./goals";
import type { Store } from "./store";

export type Period = { kind: "weekly" | "monthly"; key: string; from: Day; to: Day };
export function period(kind: Period["kind"], today: Day): Period {
  if (kind === "weekly") { const from = addDays(weekStart(today), weekday(today) <= 3 ? -7 : 0); return { kind, key: from, from, to: addDays(from, 6) }; }
  // the monthly review looks back at the month that just ended
  const to = addDays(today, -Number(today.slice(8)));
  return { kind, key: monthOf(to), from: `${monthOf(to)}-01`, to };
}

export function summary(s: Store, p: Period, today: Day) {
  const wins: string[] = [], misses: string[] = [];
  const end = p.to < today ? p.to : today;
  for (const h of s.all("habit")) {
    if (h.hidden || !h.freq) continue;
    const done = doneDays(s, h.id);
    let got = 0, due = 0;
    for (let d = p.from; d <= end; d = addDays(d, 1)) {
      if (h.createdOn && d < h.createdOn && !done.has(d)) continue;
      if (done.has(d)) got++;
      if (h.freq.kind === "daily" || (h.freq.kind === "weekdays" && h.freq.days.includes(new Date(d + "T12:00").getDay() || 7))) due++;
    }
    if (h.freq.kind === "weekly") due = p.kind === "weekly" ? h.freq.times : Math.round((h.freq.times * Number(p.to.slice(8))) / 7);
    if (!due) continue;
    (got >= due ? wins : misses).push(`${h.name}: ${got} of ${due} days.`);
  }
  const tasks = s.all("task").filter((t) => t.date >= p.from && t.date <= end);
  const finished = s.all("task").filter((t) => t.done && t.doneOn >= p.from && t.doneOn <= end).length;
  if (finished) wins.push(`${finished} task${finished === 1 ? "" : "s"} finished.`);
  const openTop = tasks.filter((t) => t.top && !t.done);
  if (openTop.length) misses.push(`${openTop.length} top priorit${openTop.length === 1 ? "y" : "ies"} left undone.`);
  for (const g of s.all("goal")) {
    if (g.dropped) continue;
    const st = goalStatus(s, g, today).status;
    if (st === "behind") misses.push(`${g.title}: behind.`);
    if (st === "done") wins.push(`${g.title}: done.`);
    if (st === "needs") misses.push(`${g.title}: needs a target.`);
  }
  const days = s.all("day").filter((d) => d.date >= p.from && d.date <= end && d.screenMin != null);
  if (days.length) {
    const avg = Math.round(days.reduce((a, d) => a + d.screenMin, 0) / days.length);
    const limit = s.get("settings")?.screenLimit;
    (limit && avg > limit ? misses : wins).push(`Screen time: ${Math.floor(avg / 60)}h ${avg % 60}m a day.`);
  }
  return { wins, misses };
}
