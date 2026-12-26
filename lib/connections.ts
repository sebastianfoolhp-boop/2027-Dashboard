"use client";
import { api } from "./client";
import { isDuplicate, type Workout } from "./workouts";
import type { Store } from "./store";
import type { CalEvent } from "./agenda";

export const connections = (s: Store) => s.get("connections") ?? ({} as Record<string, any>);
export const setConnection = (s: Store, patch: Record<string, any>) => s.put("connections", patch, "connections");

/** With no change it refreshes; otherwise it adds a calendar link or removes one. */
export async function refreshOutlook(store: Store, change?: { url: string } | { remove: number }) {
  try {
    const r = await api("/api/calendar", change ?? {});
    // a calendar that failed to load this time keeps the events it had
    const kept = change ? [] : (store.meta.outlook?.events ?? []).filter((e: CalEvent) => r.failed?.includes(e.cal ?? 0));
    await store.setMeta("outlook", r.connected ? { events: [...r.events, ...kept], at: r.at, error: r.error } : null);
    const known = connections(store);
    if (change || known.outlookCount !== r.count) setConnection(store, { outlook: r.connected, outlookCount: r.count });
  } catch (e) {
    if (change) throw e;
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
