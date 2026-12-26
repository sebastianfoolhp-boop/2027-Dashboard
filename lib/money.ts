import type { Item } from "./store";

/** Add money in whole cents so 0.1 + 0.2 stays 0.30. */
export const sum = (list: unknown[]) => list.reduce<number>((a, b) => a + Math.round(Number(b || 0) * 100), 0) / 100;
export const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n % 1 ? 2 : 0 });

export function totals(txns: Item[], month: string) {
  const inMonth = txns.filter((t) => String(t.date).startsWith(month));
  const income = sum(inMonth.filter((t) => t.kind === "income").map((t) => t.amount));
  const spending = sum(inMonth.filter((t) => t.kind === "expense").map((t) => t.amount));
  const byCategory: Record<string, number> = {};
  for (const t of inMonth) if (t.kind === "expense") byCategory[t.categoryId || ""] = sum([byCategory[t.categoryId || ""], t.amount]);
  return { income, spending, net: sum([income, -spending]), byCategory };
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = ""; rows.push(row); row = [];
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
export function parseDate(v: string): string | null {
  let m = v.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = v.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/); // US order
  return m ? `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : null;
}
export function parseAmount(v: string): number | null {
  const neg = /^\s*\(.*\)\s*$|-/.test(v);
  const n = Number(v.replace(/[^0-9.]/g, ""));
  return /\d/.test(v) && Number.isFinite(n) ? (neg ? -n : n) : null;
}

/** Ids come from the content, so importing the same file twice adds nothing. */
export function csvToTxns(rows: string[][], col: { date: number; amount: number; note: number }, negativeIsSpending: boolean) {
  const seen = new Map<string, number>(), out: (Record<string, any> & { id: string })[] = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const date = parseDate(r[col.date] ?? ""), amount = parseAmount(r[col.amount] ?? ""), note = (r[col.note] ?? "").trim();
    if (!date || amount === null || amount === 0) { skipped++; continue; }
    const key = `${date}|${amount}|${note.toLowerCase()}`;
    const n = seen.get(key) ?? 0; seen.set(key, n + 1);
    out.push({ id: `csv:${key}|${n}`, date, note, amount: Math.abs(amount), kind: (amount < 0) === negativeIsSpending ? "expense" : "income" });
  }
  return { txns: out, skipped };
}
