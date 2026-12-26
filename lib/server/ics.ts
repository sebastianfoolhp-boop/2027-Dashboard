import ICAL from "ical.js";
import type { CalEvent } from "../agenda";

/** Turns an ICS file into the single occurrences between two dates, including repeats and moved or cancelled ones. */
export function expandIcs(text: string, from: Date, to: Date): CalEvent[] {
  const cal = new ICAL.Component(ICAL.parse(text));
  for (const zone of cal.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(zone);
  const masters: ICAL.Component[] = [], changes = new Map<string, ICAL.Component[]>();
  for (const v of cal.getAllSubcomponents("vevent")) {
    const uid = String(v.getFirstPropertyValue("uid"));
    if (v.hasProperty("recurrence-id")) changes.set(uid, [...(changes.get(uid) ?? []), v]);
    else masters.push(v);
  }
  const out: CalEvent[] = [];
  const add = (item: ICAL.Event, start: ICAL.Time, end: ICAL.Time) => {
    if (String(item.component.getFirstPropertyValue("status")).toUpperCase() === "CANCELLED") return;
    const s = start.toJSDate(), e = (end ?? start).toJSDate();
    if (e < from || s > to) return;
    const allDay = start.isDate;
    out.push({
      uid: item.uid, title: item.summary || "Busy", location: item.location || undefined, allDay,
      start: allDay ? start.toString().slice(0, 10) : s.toISOString(), end: allDay ? (end ?? start).toString().slice(0, 10) : e.toISOString(),
    });
  };
  const seen = new Set<string>();
  for (const master of masters) {
    const uid = String(master.getFirstPropertyValue("uid"));
    seen.add(uid);
    const event = new ICAL.Event(master, { exceptions: (changes.get(uid) ?? []).map((c) => new ICAL.Event(c)), strictExceptions: true });
    if (!event.isRecurring()) { add(event, event.startDate, event.endDate); continue; }
    const it = event.iterator();
    let next: ICAL.Time | null;
    for (let i = 0; i < 20000 && (next = it.next()); i++) {
      // look a little past the window: a meeting may have been moved earlier into it
      if (next.toJSDate().getTime() > to.getTime() + 31 * 864e5) break;
      const o = event.getOccurrenceDetails(next);
      add(o.item, o.startDate, o.endDate);
    }
  }
  for (const [uid, list] of changes) if (!seen.has(uid)) for (const c of list) { const e = new ICAL.Event(c); add(e, e.startDate, e.endDate); }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

const HOSTS = /(^|\.)(outlook\.office365\.com|outlook\.office\.com|outlook\.live\.com)$/i;
export function checkIcsUrl(raw: string): URL {
  let url: URL;
  try { url = new URL(raw.trim().replace(/^webcals?:/i, "https:")); } catch { throw new Error("That is not a link."); }
  if (url.protocol !== "https:" || !HOSTS.test(url.hostname) || url.port || url.username) throw new Error("Paste the ICS link from Outlook (it starts with https://outlook.office365.com or outlook.live.com).");
  return url;
}
