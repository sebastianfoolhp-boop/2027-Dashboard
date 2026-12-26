import { today, type Day } from "./dates";
import type { Item, Store } from "./store";

export const TOP_LIMIT = 3;
export const topTasks = (s: Store, day: Day) => s.all("task").filter((t) => t.date === day && t.top);
export const tasksFor = (s: Store, day: Day) => s.all("task").filter((t) => t.date === day);

/** True when picked the day before, or before noon on the day itself. */
const early = (day: Day) => today() < day || (today() === day && new Date().getHours() < 12);

export function addTask(s: Store, fields: Record<string, any>) {
  return s.put("task", { done: false, plannedDay: fields.date ? today() : null, order: Date.now(), ...fields }, undefined, "Add task");
}
export function saveTask(s: Store, t: Item, patch: Record<string, any>) {
  const moved = "date" in patch && patch.date !== t.date;
  s.put("task", { ...patch, ...(moved ? { plannedDay: patch.date ? today() : null, top: false, topEarly: false } : {}) }, t.id, "Edit task");
}
export const toggleTask = (s: Store, t: Item, day: Day) => s.put("task", { done: !t.done, doneOn: t.done ? null : day }, t.id, t.done ? "Task reopened" : "Task done");

/** Returns false when the day already has three. */
export function makeTop(s: Store, day: Day, task: Item | string): boolean {
  if (topTasks(s, day).length >= TOP_LIMIT) return false;
  if (typeof task === "string") addTask(s, { title: task, date: day, top: true, topEarly: early(day) });
  else s.put("task", { date: day, top: true, topEarly: early(day), ...(task.date !== day ? { plannedDay: today() } : {}) }, task.id, "Set top 3");
  return true;
}
export const dropTop = (s: Store, t: Item) => s.put("task", { top: false, topEarly: false }, t.id, "Remove from top 3");
