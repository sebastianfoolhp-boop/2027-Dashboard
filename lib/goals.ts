import { diffDays, monthOf, type Day } from "./dates";
import { doneDays } from "./habits";
import { sum } from "./money";
import type { Item, Store } from "./store";

export function goalCurrent(s: Store, g: Item): number {
  if (g.source === "habit") return g.sourceId ? [...doneDays(s, g.sourceId)].filter((d) => !g.startOn || d >= g.startOn).length : 0;
  if (g.source === "books") return s.all("book").filter((b) => b.status === "done" && (!g.startOn || !b.finishedOn || b.finishedOn >= g.startOn)).length;
  if (g.source === "savings") return sum(s.all("deposit").filter((d) => d.savingsId === g.sourceId).map((d) => d.amount));
  return Number(g.current ?? 0);
}

export const visibleGoals = (s: Store) => s.all("goal").filter((g) => !g.dropped && !g.hidden);

export type Status = "needs" | "done" | "on" | "behind";
export const statusText: Record<Status, string> = { needs: "Needs a target", done: "Done", on: "On track", behind: "Behind" };

export function goalStatus(s: Store, g: Item, today: Day): { status: Status; current: number; expected: number; pct: number } {
  const current = goalCurrent(s, g);
  const lateMilestone = s.all("milestone").some((m) => m.goalId === g.id && !m.done && m.month && m.month < monthOf(today));
  const has = g.target != null && g.target !== "" && Number(g.target) > 0 && !!g.deadline;
  if (!has) return { status: lateMilestone ? "behind" : "needs", current, expected: 0, pct: 0 };
  const target = Number(g.target), start = g.startOn ?? today;
  const span = Math.max(1, diffDays(start, g.deadline));
  const expected = target * Math.min(1, Math.max(0, diffDays(start, today) / span));
  const pct = Math.min(100, Math.round((current / target) * 100));
  const status: Status = current >= target ? "done" : lateMilestone || today > g.deadline || current < Math.floor(expected) ? "behind" : "on";
  return { status, current, expected, pct };
}
