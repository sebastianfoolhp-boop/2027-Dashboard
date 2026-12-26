// A "day" is a YYYY-MM-DD string in whatever time zone the device is in right now.
export type Day = string;
const pad = (n: number) => String(n).padStart(2, "0");
export const dayOf = (d: Date): Day => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = (): Day => dayOf(new Date());
const utc = (k: Day) => { const [y, m, d] = k.split("-").map(Number); return Date.UTC(y, m - 1, d); };
export const addDays = (k: Day, n: number): Day => new Date(utc(k) + n * 864e5).toISOString().slice(0, 10);
export const diffDays = (a: Day, b: Day) => Math.round((utc(b) - utc(a)) / 864e5);
/** 1 = Monday … 7 = Sunday */
export const weekday = (k: Day) => new Date(utc(k)).getUTCDay() || 7;
export const weekStart = (k: Day) => addDays(k, 1 - weekday(k));
export const monthOf = (k: Day) => k.slice(0, 7);
export const startOfDayMs = (k: Day) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d).getTime(); };
export const fmtDay = (k: Day, o: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) =>
  new Date(utc(k)).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
export const fmtMonth = (m: string) => fmtDay(`${m}-01`, { month: "long", year: "numeric" });

export type Seen = { at: number; day: Day; offset: number };
/** Dates you never lived because you flew east (e.g. Los Angeles to Tokyo drops a day). */
export function skippedDays(prev: Seen, now: Seen): Day[] {
  const jumpedHours = (now.offset - prev.offset) / 60;
  if (jumpedHours < 6 || now.at - prev.at > 48 * 36e5) return [];
  const out: Day[] = [];
  for (let d = addDays(prev.day, 1); d < now.day; d = addDays(d, 1)) out.push(d);
  return out;
}
export const seenNow = (): Seen => ({ at: Date.now(), day: today(), offset: -new Date().getTimezoneOffset() });
