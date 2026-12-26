export type Rec = { id: string; type: string; data: Record<string, any>; stamps: Record<string, number> };

/** Field by field, the newest stamp wins. Same rule as push_records() in SQL. */
export function merge(local: Rec | undefined, remote: Rec): Rec {
  if (!local) return { id: remote.id, type: remote.type, data: { ...remote.data }, stamps: { ...remote.stamps } };
  const data = { ...local.data }, stamps = { ...local.stamps };
  for (const [k, t] of Object.entries(remote.stamps)) {
    if (t > (stamps[k] ?? 0)) { data[k] = remote.data[k] ?? null; stamps[k] = t; }
  }
  return { ...local, data, stamps };
}
