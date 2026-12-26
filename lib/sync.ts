import type { Rec } from "./merge";
import type { Store, Row } from "./store";

export interface Transport {
  push(changes: Rec[]): Promise<void>;
  pull(after: number): Promise<(Rec & { seq: number })[]>;
}

/** Split by size so a photo-heavy queue still gets through on a slow phone. */
function chunks(rows: Row[], maxBytes = 900_000, maxRows = 100) {
  const out: Row[][] = []; let cur: Row[] = [], size = 0;
  for (const r of rows) {
    const n = JSON.stringify(r.data).length;
    if (cur.length && (size + n > maxBytes || cur.length >= maxRows)) { out.push(cur); cur = []; size = 0; }
    cur.push(r); size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

export async function syncOnce(store: Store, t: Transport) {
  for (const part of chunks(store.dirty())) {
    const snapshot = structuredClone(part);
    await t.push(snapshot.map(({ id, type, data, stamps }) => ({ id, type, data, stamps })));
    store.sent(snapshot);
  }
  for (;;) {
    const page = await t.pull(store.meta.cursor ?? 0);
    if (!page.length) break;
    await store.applyRemote(page, Number(page.at(-1)!.seq));
  }
}
