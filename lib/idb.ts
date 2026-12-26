import type { Disk, Row } from "./store";

const req = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export function idbDisk(name: string): Disk {
  const db = new Promise<IDBDatabase>((ok, no) => {
    const open = indexedDB.open(name, 1);
    open.onupgradeneeded = () => { open.result.createObjectStore("rows", { keyPath: "id" }); open.result.createObjectStore("meta"); };
    open.onsuccess = () => ok(open.result);
    open.onerror = () => no(open.error);
  });
  const done = (tx: IDBTransaction) => new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error); });
  return {
    async load() {
      const tx = (await db).transaction(["rows", "meta"]);
      const meta = tx.objectStore("meta");
      const [rows, keys, values] = await Promise.all([req<Row[]>(tx.objectStore("rows").getAll()), req(meta.getAllKeys()), req(meta.getAll())]);
      return { rows, meta: Object.fromEntries(keys.map((k, i) => [String(k), values[i]])) };
    },
    async put(rows) {
      const tx = (await db).transaction("rows", "readwrite");
      rows.forEach((r) => tx.objectStore("rows").put(r));
      await done(tx);
    },
    async setMeta(key, value) {
      const tx = (await db).transaction("meta", "readwrite");
      tx.objectStore("meta").put(value, key);
      await done(tx);
    },
  };
}
export const deleteDb = (name: string) => new Promise<void>((ok) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => ok(); });
