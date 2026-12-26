import { merge, type Rec } from "./merge";

export type Row = Rec & { dirty?: boolean };
/** Where rows are kept on the device. IndexedDB in the app, memory in tests. */
export interface Disk {
  load(): Promise<{ rows: Row[]; meta: Record<string, any> }>;
  put(rows: Row[]): Promise<void>;
  setMeta(key: string, value: any): Promise<void>;
}
export const memoryDisk = (): Disk => {
  const rows = new Map<string, Row>(), meta: Record<string, any> = {};
  return {
    load: async () => ({ rows: structuredClone([...rows.values()]), meta: { ...meta } }),
    put: async (r) => r.forEach((x) => rows.set(x.id, structuredClone(x))),
    setMeta: async (k, v) => { meta[k] = v; },
  };
};

export type Item = { id: string; type: string; [k: string]: any };
type Change = { id: string; before: Record<string, any> | null };

export class Store {
  rows = new Map<string, Row>();
  meta: Record<string, any> = {};
  version = 0;
  /** Counts your own changes, for the undo pop-up. */
  actions = 0;
  private clock = 0;
  private listeners = new Set<() => void>();
  private history: { label: string; changes: Change[] }[] = [];
  private group: Change[] | null = null;
  private cache = new Map<string, Item[]>();
  private writing: Promise<void> = Promise.resolve();
  onLocalChange: () => void = () => {};
  onError: (e: unknown) => void = () => {};

  constructor(private disk: Disk) {}

  async load() {
    const { rows, meta } = await this.disk.load();
    this.meta = meta;
    for (const r of rows) { this.rows.set(r.id, r); this.tick(r); }
    this.emit();
  }
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  private emit() { this.version++; this.cache.clear(); this.listeners.forEach((f) => f()); }
  private tick(r: Rec) { for (const t of Object.values(r.stamps)) if (t > this.clock) this.clock = t; }
  private stamp() { return (this.clock = Math.max(Date.now(), this.clock + 1)); }
  private write(rows: Row[]) {
    const copy = structuredClone(rows);
    this.writing = this.writing.then(() => this.disk.put(copy)).catch((e) => this.onError(e));
  }
  /** Resolves when everything so far is on disk. */
  flushed() { return this.writing; }

  get(id: string): Item | undefined {
    const r = this.rows.get(id);
    return r && !r.data.deleted ? { ...r.data, id: r.id, type: r.type } : undefined;
  }
  all<T extends Item = Item>(type: string): T[] {
    let list = this.cache.get(type);
    if (!list) {
      list = [];
      for (const r of this.rows.values()) if (r.type === type && !r.data.deleted) list.push({ ...r.data, id: r.id, type });
      list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id));
      this.cache.set(type, list);
    }
    return list as T[];
  }

  /** Create or patch. Only fields that actually change get a new stamp. */
  put(type: string, patch: Record<string, any>, id: string = crypto.randomUUID(), label = "Change"): string {
    const old = this.rows.get(id);
    const data = { ...old?.data }, stamps = { ...old?.stamps };
    const { id: _i, type: _t, ...fields } = patch;
    if (old?.data.deleted && !("deleted" in fields)) fields.deleted = false;
    let t = 0;
    for (const [k, v] of Object.entries(fields)) {
      const value = v === undefined ? null : v;
      if (old && JSON.stringify(data[k] ?? null) === JSON.stringify(value)) continue;
      data[k] = value; stamps[k] = t ||= this.stamp();
    }
    if (old && !t) return id;
    const row: Row = { id, type: old?.type ?? type, data, stamps, dirty: true };
    this.record(label, { id, before: old ? old.data : null });
    this.rows.set(id, row);
    this.write([row]); this.emit(); this.onLocalChange();
    return id;
  }
  remove(id: string, label = "Delete") { if (this.rows.has(id)) this.put("", { deleted: true }, id, label); }

  /** Template rows get the oldest possible stamp, so they never overwrite a real edit. */
  seed(list: { id: string; type: string; data: Record<string, any> }[]) {
    const added: Row[] = [];
    for (const x of list) {
      if (this.rows.has(x.id)) continue;
      const row: Row = { ...x, stamps: Object.fromEntries(Object.keys(x.data).map((k) => [k, 1])), dirty: true };
      this.rows.set(x.id, row); added.push(row);
    }
    if (added.length) { this.write(added); this.emit(); this.onLocalChange(); }
  }

  private record(label: string, change: Change) {
    this.actions++;
    if (this.group) { this.group.push(change); return; }
    this.history.push({ label, changes: [change] });
    if (this.history.length > 50) this.history.shift();
  }
  /** Several writes that undo as one. */
  batch(label: string, fn: () => void) {
    if (this.group) return fn();
    this.group = [];
    try { fn(); } finally {
      const changes = this.group; this.group = null;
      if (changes.length) this.history.push({ label, changes });
    }
  }
  get undoLabel() { return this.history.at(-1)?.label; }
  undo() {
    const step = this.history.pop();
    if (!step) return;
    this.group = [];
    for (const { id, before } of [...step.changes].reverse()) {
      if (!before) { this.put("", { deleted: true }, id); continue; }
      const now = this.rows.get(id)!.data;
      const patch: Record<string, any> = {};
      for (const k of new Set([...Object.keys(now), ...Object.keys(before)])) patch[k] = before[k] ?? (k === "deleted" ? false : null);
      this.put("", patch, id);
    }
    this.group = null; this.emit();
  }
  forgetHistory() { this.history = []; this.emit(); }

  dirty(): Row[] { return [...this.rows.values()].filter((r) => r.dirty); }
  /** Mark rows as sent, unless they changed again while in flight. */
  sent(snapshot: Row[]) {
    const clean: Row[] = [];
    for (const s of snapshot) {
      const r = this.rows.get(s.id);
      if (r && JSON.stringify(r.stamps) === JSON.stringify(s.stamps)) { const c = { ...r, dirty: false }; this.rows.set(c.id, c); clean.push(c); }
    }
    if (clean.length) { this.write(clean); this.emit(); }
  }
  async applyRemote(list: Rec[], cursor: number) {
    const changed: Row[] = [];
    for (const remote of list) {
      const local = this.rows.get(remote.id);
      const next: Row = { ...merge(local, remote), dirty: local?.dirty ?? false };
      this.tick(next);
      if (local && JSON.stringify(local.stamps) === JSON.stringify(next.stamps)) continue;
      this.rows.set(next.id, next); changed.push(next);
    }
    if (changed.length) { this.write(changed); this.emit(); }
    await this.writing;
    await this.setMeta("cursor", cursor);
  }
  /** Redraw after device-only data changes. */
  touch() { this.emit(); }
  async setMeta(key: string, value: any) { this.meta[key] = value; await this.disk.setMeta(key, value); }
}
