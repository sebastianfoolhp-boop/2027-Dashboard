import type { Store } from "./store";

export type Backup = { app: "2027"; version: 1; exportedAt: string; records: { id: string; type: string; data: Record<string, any> }[] };

export function exportAll(s: Store): Backup {
  const records = [...s.rows.values()].filter((r) => !r.data.deleted).map(({ id, type, data }) => ({ id, type, data }));
  return { app: "2027", version: 1, exportedAt: new Date().toISOString(), records };
}
/** Adds and updates by id. Never deletes, and importing twice changes nothing. */
export function importAll(s: Store, file: unknown): number {
  const b = file as Backup;
  if (b?.app !== "2027" || !Array.isArray(b.records)) throw new Error("This is not a 2027 export file.");
  const good = b.records.filter((r) => r && typeof r.id === "string" && typeof r.type === "string" && r.data && typeof r.data === "object");
  s.batch("Import", () => good.forEach((r) => s.put(r.type, r.data, r.id, "Import")));
  return good.length;
}
