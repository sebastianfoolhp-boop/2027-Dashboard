import { dayOf } from "./dates";
import type { Item } from "./store";

export type Workout = { sport: string; date: string; startAt: number | null; minutes: number | null; km: number | null; source: string; externalId?: string };

/** Same activity from two places: close start time, or same day with matching length and distance. */
export function isDuplicate(a: Partial<Workout> | Item, b: Partial<Workout> | Item): boolean {
  if (a.externalId && a.externalId === b.externalId) return true;
  const close = (x?: number | null, y?: number | null) => x != null && y != null && Math.abs(x - y) <= Math.max(x, y) * 0.1;
  if (a.startAt && b.startAt) return Math.abs(a.startAt - b.startAt) < 10 * 60_000;
  return a.date === b.date && String(a.sport).toLowerCase() === String(b.sport).toLowerCase() && (close(a.minutes, b.minutes) || close(a.km, b.km));
}

const haversine = (a: number[], b: number[]) => {
  const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

/** Reads GPX and TCX without a parser library, so it also runs offline and in tests. */
export function parseTrack(xml: string): Workout {
  const tcx = /<TrainingCenterDatabase/.test(xml);
  if (!tcx && !/<gpx[\s>]/.test(xml)) throw new Error("Not a GPX or TCX file.");
  const all = (re: RegExp) => [...xml.matchAll(re)].map((m) => m[1]);
  const times = all(tcx ? /<Time>([^<]+)<\/Time>/g : /<trkpt[\s\S]*?<time>([^<]+)<\/time>/g).map((t) => Date.parse(t)).filter(Number.isFinite);
  let km: number | null = null, seconds: number | null = null;
  if (tcx) {
    const laps = xml.match(/<Lap[\s\S]*?<\/Lap>/g) ?? [];
    const lapSum = (tag: string) => laps.reduce((n, l) => n + Number(l.replace(/<Track>[\s\S]*?<\/Track>/g, "").match(new RegExp(`<${tag}>([^<]+)<`))?.[1] ?? 0), 0);
    km = lapSum("DistanceMeters") / 1000 || null;
    seconds = lapSum("TotalTimeSeconds") || null;
  } else {
    const pts = [...xml.matchAll(/<trkpt\s[^>]*>/g)].map((m) => [Number(m[0].match(/lat="([^"]+)"/)?.[1]), Number(m[0].match(/lon="([^"]+)"/)?.[1])]);
    let d = 0;
    for (let i = 1; i < pts.length; i++) d += haversine(pts[i - 1], pts[i]) || 0;
    km = d || null;
  }
  if (!seconds && times.length > 1) seconds = (times.at(-1)! - times[0]) / 1000;
  const startAt = times[0] ?? (Date.parse(xml.match(/<Id>([^<]+)<\/Id>/)?.[1] ?? "") || null);
  if (!startAt) throw new Error("No time found in this file.");
  const sport = xml.match(/<Activity\s+Sport="([^"]+)"/)?.[1] ?? xml.match(/<type>([^<]+)<\/type>/)?.[1] ?? "Workout";
  return { sport, startAt, date: dayOf(new Date(startAt)), minutes: seconds ? Math.round(seconds / 60) : null, km: km ? Math.round(km * 100) / 100 : null, source: tcx ? "TCX" : "GPX" };
}
