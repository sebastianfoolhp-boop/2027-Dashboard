"use client";
import { api } from "./client";
import { isDuplicate, type Workout } from "./workouts";
import type { Store } from "./store";

export const connections = (s: Store) => s.get("connections") ?? ({} as Record<string, any>);
export const setConnection = (s: Store, patch: Record<string, any>) => s.put("connections", patch, "connections");

export async function refreshOutlook(store: Store, url?: string) {
  try {
    const r = await api("/api/calendar", url === undefined ? {} : { url });
    await store.setMeta("outlook", r.connected ? { events: r.events, at: r.at } : null);
    if (url !== undefined) setConnection(store, { outlook: r.connected });
  } catch (e) {
    if (url !== undefined) throw e;
    await store.setMeta("outlook", { ...store.meta.outlook, error: (e as Error).message });
  }
  store.touch();
}

/** Adds only what is new. Returns [added, skipped]. */
export function addWorkouts(s: Store, list: (Workout & { title?: string })[]): [number, number] {
  let added = 0, skipped = 0;
  s.batch("Import workouts", () => {
    for (const w of list) {
      const id = w.externalId ?? `file:${w.startAt}:${w.sport}`;
      // a deleted workout stays deleted
      if (s.rows.has(id) || s.all("workout").some((x) => isDuplicate(x, w))) { skipped++; continue; }
      s.put("workout", w, id, "Import workouts"); added++;
    }
  });
  return [added, skipped];
}

export async function syncStrava(store: Store) {
  const r = await api("/api/strava/sync");
  const result = addWorkouts(store, r.activities);
  await store.setMeta("strava", { at: r.at });
  store.touch();
  return result;
}
