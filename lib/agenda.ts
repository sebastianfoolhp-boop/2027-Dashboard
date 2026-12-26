import { addDays, dayOf, type Day } from "./dates";
import type { Store } from "./store";

export const MAX_CALENDARS = 6;
export type CalEvent = { cal?: number; uid: string; title: string; start: string; end: string; allDay: boolean; location?: string };
export type AgendaItem = { id: string; title: string; time: string; sort: number; from: "Outlook" | "Added" | "Date" | "Trip" };

/** By date, until you move one; then your order wins. */
export const sortDates = <T extends Record<string, any>>(list: T[]) =>
  [...list].sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || String(a.date ?? "9").localeCompare(String(b.date ?? "9")));

const clock = (d: Date) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export function agenda(s: Store, day: Day): AgendaItem[] {
  const out: AgendaItem[] = [];
  for (const e of s.all("event")) if (e.date === day) {
    const time = e.time ? clock(new Date(`${day}T${e.time}`)) + (e.endTime ? ` – ${clock(new Date(`${day}T${e.endTime}`))}` : "") : "All day";
    out.push({ id: e.id, title: e.title, time, sort: e.time ? Number(e.time.replace(":", "")) : -1, from: "Added" });
  }
  for (const e of (s.meta.outlook?.events ?? []) as CalEvent[]) {
    if (e.allDay) {
      if (day >= e.start && day < (e.end > e.start ? e.end : addDays(e.start, 1))) out.push({ id: e.uid + e.start, title: e.title, time: "All day", sort: -1, from: "Outlook" });
      continue;
    }
    const a = new Date(e.start), b = new Date(e.end);
    if (dayOf(a) <= day && day <= dayOf(new Date(Math.max(a.getTime(), b.getTime() - 1))))
      out.push({ id: e.uid + e.start, title: e.title, time: `${clock(a)} – ${clock(b)}`, sort: dayOf(a) < day ? 0 : a.getHours() * 100 + a.getMinutes(), from: "Outlook" });
  }
  for (const d of s.all("date")) if (!d.hidden && d.date && day >= d.date && day <= (d.end || d.date)) out.push({ id: d.id, title: d.title, time: "All day", sort: -2, from: "Date" });
  return out.sort((a, b) => a.sort - b.sort);
}
