"use client";
import { useEffect, useState } from "react";
import { useStore, useToday } from "../app";
import { Bar, Button, Card, Empty, Page, Tabs } from "../ui";
import { Collection, shrinkPhoto, type Field } from "../editor";
import { TaskRow, QuickAdd } from "./tasks";
import { addDays, diffDays, fmtDay, fmtMonth, monthOf } from "@/lib/dates";
import { csvToTxns, parseCsv, sum, totals, usd } from "@/lib/money";
import { parseTrack } from "@/lib/workouts";
import { addWorkouts, connections, syncStrava } from "@/lib/connections";
import type { Item, Store } from "@/lib/store";

const byDateDesc = (a: Item, b: Item) => String(b.date).localeCompare(String(a.date));
const cats = (s: Store, scope: string): [string, string][] => s.all("category").filter((c) => c.scope === scope && !c.hidden).map((c) => [c.id, c.name]);

/* ---------- Workouts ---------- */
export function Workouts() {
  const store = useStore(), today = useToday();
  const [msg, setMsg] = useState("");
  const list = [...store.all("workout")].sort(byDateDesc);
  const week = list.filter((w) => w.date >= addDays(today, -6));
  const fields: Field[] = [
    { key: "sport", label: "What (run, lift, swim…)", required: true }, { key: "date", label: "Day", type: "date", required: true },
    { key: "minutes", label: "Minutes", type: "number" }, { key: "km", label: "Distance (km)", type: "number" }, { key: "notes", label: "Notes", type: "textarea" },
  ];
  const run = async (fn: () => Promise<[number, number]>) => {
    setMsg("Working…");
    try { const [a, s] = await fn(); setMsg(`${a} added. ${s} skipped as duplicates.`); } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <Page title="Workouts" sub={`Last 7 days: ${week.length} workouts, ${Math.round(sum(week.map((w) => w.minutes)))} minutes.`}>
      <Card title="Log">
        <Collection type="workout" fields={fields} items={list.slice(0, 60)} defaults={{ date: today, source: "Manual" }} addLabel="Log a workout" empty="Nothing logged yet."
          title={(w) => w.title || w.sport} sub={(w) => [fmtDay(w.date), w.minutes && `${w.minutes} min`, w.km && `${w.km} km`, w.source].filter(Boolean).join(" · ")} />
      </Card>
      <Card title="Import">
        <label className="flex flex-col gap-1"><span className="muted text-sm">GPX or TCX files</span>
          <input type="file" multiple accept=".gpx,.tcx" className="input" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; run(async () => addWorkouts(store, await Promise.all(files.map(async (f) => parseTrack(await f.text()))))); }} />
        </label>
        {connections(store).strava && <Button className="mt-3" onClick={() => run(() => syncStrava(store))}>Sync Strava now</Button>}
        {msg && <p className="mt-2 text-sm" role="status">{msg}</p>}
      </Card>
      <Card title="Races and competitions">
        <Collection type="race" items={[...store.all("race")].sort((a, b) => String(a.date ?? "9").localeCompare(String(b.date ?? "9")))} addLabel="Add race" empty="No races yet."
          fields={[{ key: "title", label: "Name", required: true }, { key: "date", label: "Day", type: "date" }, { key: "place", label: "Where" }, { key: "result", label: "Result" }]}
          sub={(r) => [r.date ? fmtDay(r.date, { month: "short", day: "numeric", year: "numeric" }) : "Date needed", r.date && r.date >= today && `in ${diffDays(today, r.date)} days`, r.place, r.result].filter(Boolean).join(" · ")} />
      </Card>
      <Card title="Training plan">
        <Collection type="plan" reorder items={store.all("plan")} fields={[{ key: "title", label: "Session", required: true }, { key: "notes", label: "Details", type: "textarea" }]} addLabel="Add session" empty="Empty. Add your own plan when you have one." sub={(p) => p.notes} />
      </Card>
    </Page>
  );
}

/* ---------- Sleep and screen time ---------- */
const afterNoon = (t: string) => { const [h, m] = t.split(":").map(Number); return (h * 60 + m + 720) % 1440; };
const clockText = (mins: number) => { const t = (mins + 720) % 1440; return new Date(2000, 0, 1, Math.floor(t / 60), t % 60).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); };
const hours = (m: number) => `${Math.floor(m / 60)}h ${Math.round(m % 60)}m`;
export const slept = (bed: string, wake: string) => (afterNoon(wake) - afterNoon(bed) + 1440) % 1440;

export function Sleep() {
  const store = useStore(), today = useToday();
  const days = [...store.all("day")].sort(byDateDesc);
  const recent = days.filter((d) => d.date > addDays(today, -14));
  const beds = recent.filter((d) => d.bed).map((d) => afterNoon(d.bed));
  const avgBed = beds.length ? beds.reduce((a, b) => a + b, 0) / beds.length : 0;
  const steady = beds.length ? Math.round((beds.filter((b) => Math.abs(b - avgBed) <= 30).length / beds.length) * 100) : null;
  const nights = recent.filter((d) => d.bed && d.wake).map((d) => slept(d.bed, d.wake));
  const screens = recent.filter((d) => d.screenMin != null);
  const target = store.get("settings")?.sleepTarget;
  const fields: Field[] = [
    { key: "date", label: "Morning you woke up", type: "date", required: true }, { key: "bed", label: "Bedtime", type: "time" },
    { key: "wake", label: "Wake time", type: "time" }, { key: "screenMin", label: "Screen time that day (minutes)", type: "number" },
  ];
  const stat = (k: string, v: string) => <div className="rounded-xl bg-line p-3 text-center"><div className="muted text-xs">{k}</div><div className="font-serif text-xl">{v}</div></div>;
  return (
    <Page title="Sleep" sub="Last 14 days.">
      <div className="grid grid-cols-2 gap-2">
        {stat("Bedtime within 30 min", steady === null ? "No data" : `${steady}%`)}
        {stat("Average bedtime", beds.length ? clockText(Math.round(avgBed)) : "No data")}
        {stat("Average sleep", nights.length ? hours(sum(nights) / nights.length) : "No data")}
        {stat("Average screen time", screens.length ? hours(sum(screens.map((d) => d.screenMin)) / screens.length) : "No data")}
      </div>
      <p className="muted text-sm">Sleep target: {target ? `${target} hours` : "Needs a target"}. <a className="underline" href="#/settings">Change in Settings</a></p>
      <Card title="Nights">
        <Collection type="day" fields={fields} items={days.filter((d) => d.bed || d.wake || d.screenMin != null).slice(0, 30)} defaults={{ date: today }} addLabel="Add a night" empty="Nothing logged yet."
          title={(d) => fmtDay(d.date, { weekday: "short", month: "short", day: "numeric" })}
          sub={(d) => [d.bed && d.wake && `${d.bed} to ${d.wake}, ${hours(slept(d.bed, d.wake))}`, d.screenMin != null && `screen ${hours(d.screenMin)}`].filter(Boolean).join(" · ")} />
      </Card>
    </Page>
  );
}

/* ---------- Money and Business ---------- */
const txnFields = (s: Store, scope: "money" | "business"): Field[] => [
  { key: "date", label: "Day", type: "date", required: true }, { key: "amount", label: "Amount", type: "number", required: true },
  { key: "kind", label: "Type", type: "select", required: true, options: scope === "money" ? [["expense", "Spending"], ["income", "Income"]] : [["expense", "Cost"], ["income", "Revenue"]] },
  { key: "categoryId", label: "Category", type: "select", options: scope === "money" ? [...cats(s, "expense"), ...cats(s, "income")] : cats(s, "business") },
  { key: "note", label: "Note" },
];
const txnTitle = (s: Store) => (t: Item) => `${t.kind === "income" ? "+" : "−"}${usd(Number(t.amount))} ${t.note || s.get(t.categoryId)?.name || ""}`;

function MonthPicker({ month, set }: { month: string; set: (m: string) => void }) {
  const shift = (n: number) => { const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + n, 1)); set(d.toISOString().slice(0, 7)); };
  return <div className="flex items-center gap-2"><Button onClick={() => shift(-1)}>Earlier</Button><span className="flex-1 text-center font-serif text-xl">{fmtMonth(month)}</span><Button onClick={() => shift(1)}>Later</Button></div>;
}

function CsvImport() {
  const store = useStore();
  const [rows, setRows] = useState<string[][] | null>(null);
  const [col, setCol] = useState({ date: 0, amount: 1, note: 2 });
  const [neg, setNeg] = useState(true);
  const [msg, setMsg] = useState("");
  const preview = rows && csvToTxns(rows, col, neg);
  return (
    <Card title="Import a bank CSV">
      <input type="file" accept=".csv,text/csv" className="input" onChange={async (e) => {
        const file = e.target.files?.[0]; if (!file) return; e.target.value = "";
        const r = parseCsv(await file.text());
        const find = (re: RegExp, fallback: number) => { const i = r[0]?.findIndex((h) => re.test(h)) ?? -1; return i < 0 ? fallback : i; };
        setRows(r); setMsg(""); setCol({ date: find(/date/i, 0), amount: find(/amount/i, 1), note: find(/desc|merchant|name|memo/i, 2) });
      }} />
      {rows && preview && (
        <div className="mt-3 flex flex-col gap-2">
          {(["date", "amount", "note"] as const).map((k) => (
            <label key={k} className="flex items-center gap-2"><span className="muted w-24 capitalize">{k === "note" ? "Description" : k}</span>
              <select className="input flex-1" value={col[k]} onChange={(e) => setCol({ ...col, [k]: Number(e.target.value) })}>{rows[0].map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}</select></label>
          ))}
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={neg} onChange={(e) => setNeg(e.target.checked)} />Negative numbers are spending</label>
          <p className="muted text-sm">{preview.txns.length} rows ready{preview.skipped ? `, ${preview.skipped} unreadable` : ""}. First: {preview.txns[0] ? `${preview.txns[0].date} ${preview.txns[0].kind} ${usd(preview.txns[0].amount)} ${preview.txns[0].note}` : "none"}</p>
          <Button tone="gold" disabled={!preview.txns.length} onClick={() => {
            let n = 0;
            store.batch("Import CSV", () => preview.txns.forEach(({ id, ...t }) => { if (!store.rows.has(id)) { store.put("txn", t, id); n++; } }));
            setMsg(`${n} added. ${preview.txns.length - n} already there.`); setRows(null);
          }}>Import</Button>
        </div>
      )}
      {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
    </Card>
  );
}

export function Money() {
  const store = useStore(), today = useToday();
  const [month, setMonth] = useState(monthOf(today));
  const txns = store.all("txn");
  const t = totals(txns, month);
  const spendCats = store.all("category").filter((c) => c.scope === "expense" && !c.hidden);
  const budget = sum(spendCats.map((c) => c.budget));
  const goals = store.all("savings");
  return (
    <Page title="Money">
      <MonthPicker month={month} set={setMonth} />
      <div className="grid grid-cols-3 gap-2 text-center">{[["Income", t.income], ["Spending", t.spending], ["Left", t.net]].map(([k, v]) => <div key={k} className="rounded-xl bg-line p-3"><div className="muted text-xs">{k}</div><div className="font-serif text-lg">{usd(v as number)}</div></div>)}</div>
      <Card title="Budget" note={budget ? `${usd(t.spending)} of ${usd(budget)}` : undefined}>
        {spendCats.map((c) => {
          const spent = t.byCategory[c.id] ?? 0;
          return (
            <div key={c.id} className="border-b border-line py-2 last:border-0">
              <div className="flex justify-between"><span>{c.name}</span><span className={c.budget && spent > c.budget ? "text-[#e58b7b]" : "muted"}>{usd(spent)}{c.budget ? ` of ${usd(c.budget)}` : " · no budget"}</span></div>
              {!!c.budget && <Bar pct={(spent / c.budget) * 100} color={spent > c.budget ? "#e58b7b" : "var(--accent)"} />}
            </div>
          );
        })}
        {!!t.byCategory[""] && <p className="muted py-2">Uncategorised: {usd(t.byCategory[""])}</p>}
        <details className="mt-2"><summary className="btn">Edit categories and budgets</summary>
          {(["expense", "income"] as const).map((scope) => <div key={scope} className="mt-3"><h3 className="capitalize">{scope === "expense" ? "Spending" : "Income"} categories</h3>
            <Collection type="category" reorder hideable items={store.all("category").filter((c) => c.scope === scope)} defaults={{ scope }} addLabel="Add category"
              fields={scope === "expense" ? [{ key: "name", label: "Name", required: true }, { key: "budget", label: "Monthly budget", type: "number" }] : [{ key: "name", label: "Name", required: true }]} /></div>)}
        </details>
      </Card>
      <Card title="Transactions">
        <Collection type="txn" fields={txnFields(store, "money")} items={txns.filter((x) => x.date.startsWith(month)).sort(byDateDesc)} defaults={{ date: today, kind: "expense" }} addLabel="Add transaction" empty="Nothing this month."
          title={txnTitle(store)} sub={(x) => [fmtDay(x.date), store.get(x.categoryId)?.name ?? "No category"].join(" · ")} />
      </Card>
      <Card title="Savings goals">
        <Collection type="savings" items={goals} addLabel="Add savings goal" empty="No savings goals yet."
          fields={[{ key: "name", label: "Saving for", required: true }, { key: "target", label: "Target amount", type: "number" }, { key: "deadline", label: "By", type: "date" }]}
          sub={(g) => `${usd(sum(store.all("deposit").filter((d) => d.savingsId === g.id).map((d) => d.amount)))} of ${g.target ? usd(g.target) : "Needs a target"}${g.deadline ? ` · by ${fmtDay(g.deadline, { month: "short", year: "numeric" })}` : ""}`}
          below={(g) => (
            <div>{!!g.target && <Bar pct={(sum(store.all("deposit").filter((d) => d.savingsId === g.id).map((d) => d.amount)) / g.target) * 100} />}
              <details><summary className="btn btn-quiet">Deposits</summary>
                <Collection type="deposit" items={store.all("deposit").filter((d) => d.savingsId === g.id).sort(byDateDesc)} defaults={{ savingsId: g.id, date: today }} addLabel="Add deposit"
                  fields={[{ key: "amount", label: "Amount", type: "number", required: true }, { key: "date", label: "Day", type: "date", required: true }]} title={(d) => usd(d.amount)} sub={(d) => fmtDay(d.date)} />
              </details></div>
          )} />
      </Card>
      <CsvImport />
    </Page>
  );
}

export function Business() {
  const store = useStore(), today = useToday();
  const [month, setMonth] = useState(monthOf(today));
  const txns = store.all("biztxn");
  const t = totals(txns, month), all = totals(txns, "");
  const tasks = store.all("task").filter((x) => x.business).sort((a, b) => Number(a.done) - Number(b.done));
  return (
    <Page title="Business">
      <Card title="Milestones">
        <Collection type="bizmilestone" reorder items={store.all("bizmilestone")} fields={[{ key: "title", label: "Milestone", required: true }, { key: "date", label: "By", type: "date" }]} addLabel="Add milestone" empty="No milestones yet."
          checked={(m) => m.done} onToggle={(m) => store.put("bizmilestone", { done: !m.done }, m.id)} sub={(m) => (m.date ? fmtDay(m.date, { month: "short", day: "numeric", year: "numeric" }) : "No date")} />
      </Card>
      <Card title="Tasks">{!tasks.length && <Empty>No business tasks.</Empty>}{tasks.slice(0, 30).map((x) => <TaskRow key={x.id} t={x} showDate />)}<QuickAdd extra={{ business: true }} /></Card>
      <Card title="Revenue and costs">
        <MonthPicker month={month} set={setMonth} />
        <p className="my-3">Revenue {usd(t.income)} · Costs {usd(t.spending)} · <b>Profit {usd(t.net)}</b><br /><span className="muted text-sm">All time: {usd(all.net)}</span></p>
        <Collection type="biztxn" fields={txnFields(store, "business")} items={txns.filter((x) => x.date.startsWith(month)).sort(byDateDesc)} defaults={{ date: today, kind: "income" }} addLabel="Add revenue or cost" empty="Nothing this month."
          title={txnTitle(store)} sub={(x) => fmtDay(x.date)} />
        <details className="mt-3"><summary className="btn">Edit categories</summary>
          <Collection type="category" reorder hideable items={store.all("category").filter((c) => c.scope === "business")} defaults={{ scope: "business" }} addLabel="Add category" fields={[{ key: "name", label: "Name", required: true }]} />
        </details>
      </Card>
    </Page>
  );
}

/* ---------- Reading, Learning, Travel, Vision, Bucket, custom ---------- */
export function Reading() {
  const store = useStore(), today = useToday();
  const [tab, setTab] = useState<"reading" | "want" | "done">("reading");
  const books = store.all("book").filter((b) => (b.status || "want") === tab);
  const finished = store.all("book").filter((b) => b.status === "done" && String(b.finishedOn).startsWith(today.slice(0, 4))).length;
  const fields: Field[] = [
    { key: "title", label: "Title", required: true }, { key: "author", label: "Author" },
    { key: "status", label: "Where it is", type: "select", required: true, options: [["reading", "Reading now"], ["want", "Want to read"], ["done", "Finished"]] },
    { key: "page", label: "Current page", type: "number" }, { key: "pages", label: "Total pages", type: "number" },
    { key: "finishedOn", label: "Finished on", type: "date" }, { key: "notes", label: "Notes", type: "textarea" },
  ];
  // setting a book to finished dates it, so goals can count it
  const undated = store.all("book").filter((b) => b.status === "done" && !b.finishedOn).map((b) => b.id).join();
  useEffect(() => { if (undated) undated.split(",").forEach((id) => store.put("book", { finishedOn: today }, id)); }, [undated, today, store]);
  return (
    <Page title="Reading" sub={`${finished} finished this year.`}>
      <Tabs value={tab} onChange={setTab} options={[["reading", "Reading"], ["want", "To read"], ["done", "Finished"]]} />
      <Card><Collection key={tab} type="book" fields={fields} items={books} defaults={{ status: tab }} addLabel="Add book" empty="No books here." reorder
        sub={(b) => [b.author, b.pages ? `page ${b.page ?? 0} of ${b.pages}` : null, b.notes].filter(Boolean).join(" · ")}
        below={(b) => (b.pages ? <Bar pct={((b.page ?? 0) / b.pages) * 100} /> : null)} /></Card>
    </Page>
  );
}

function Quiz({ topicId }: { topicId: string }) {
  const store = useStore();
  const list = store.all("quiz").filter((q) => q.topicId === topicId);
  const [i, setI] = useState<number | null>(null);
  const [show, setShow] = useState(false);
  if (!list.length) return null;
  if (i === null) return <Button tone="gold" onClick={() => { setI(0); setShow(false); }}>Quiz me ({list.length})</Button>;
  const q = list[i];
  const answer = (got: boolean) => { store.put("quiz", { last: got ? "right" : "missed" }, q.id); setShow(false); setI(i + 1 < list.length ? i + 1 : null); };
  if (!q) return null;
  return (
    <div className="my-2 rounded-2xl border border-line p-3">
      <p className="muted text-xs">Question {i + 1} of {list.length}</p><p className="text-lg">{q.question}</p>
      {show ? <><p className="my-2 whitespace-pre-wrap">{q.answer}</p><div className="flex gap-2"><Button tone="gold" onClick={() => answer(true)}>Got it</Button><Button onClick={() => answer(false)}>Missed</Button></div></>
        : <div className="mt-2 flex gap-2"><Button onClick={() => setShow(true)}>Show answer</Button><Button tone="quiet" onClick={() => setI(null)}>Stop</Button></div>}
    </div>
  );
}

export function Learning() {
  const store = useStore();
  return (
    <Page title="Learning">
      <Card title="Topics">
        <Collection type="topic" reorder fields={[{ key: "name", label: "Topic", required: true }, { key: "notes", label: "Notes", type: "textarea" }]} addLabel="Add topic" empty="No topics yet."
          sub={(t) => t.notes}
          below={(t) => (
            <details><summary className="btn btn-quiet">Resources and quiz</summary>
              <h3 className="mt-2">Resources</h3>
              <Collection type="resource" items={store.all("resource").filter((r) => r.topicId === t.id)} defaults={{ topicId: t.id }} addLabel="Add resource"
                fields={[{ key: "title", label: "Title", required: true }, { key: "url", label: "Link" }, { key: "notes", label: "Notes", type: "textarea" }]}
                title={(r) => (/^https?:\/\//.test(r.url ?? "") ? <a className="underline" href={r.url} target="_blank" rel="noreferrer">{r.title}</a> : r.title)} sub={(r) => r.notes} />
              <h3 className="mt-3">Your questions</h3>
              <Quiz topicId={t.id} />
              <Collection type="quiz" items={store.all("quiz").filter((q) => q.topicId === t.id)} defaults={{ topicId: t.id }} addLabel="Write a question"
                fields={[{ key: "question", label: "Question", required: true }, { key: "answer", label: "Answer", type: "textarea", required: true }]} title={(q) => q.question} sub={(q) => q.last && `Last time: ${q.last}`} />
            </details>
          )} />
      </Card>
    </Page>
  );
}

export function Travel() {
  const store = useStore(), today = useToday();
  const trips = [...store.all("trip")].sort((a, b) => String(a.start ?? "9").localeCompare(String(b.start ?? "9")));
  return (
    <Page title="Travel">
      <Card>
        <Collection type="trip" items={trips} addLabel="Add trip" empty="No trips yet."
          fields={[{ key: "title", label: "Trip", required: true }, { key: "start", label: "Leaves", type: "date" }, { key: "end", label: "Returns", type: "date" }, { key: "budget", label: "Budget", type: "number" }, { key: "notes", label: "Notes", type: "textarea" }]}
          sub={(t) => {
            const spent = sum(store.all("tripcost").filter((c) => c.tripId === t.id).map((c) => c.amount));
            return [t.start ? `${fmtDay(t.start)}${t.end ? ` – ${fmtDay(t.end)}` : ""}` : "Date needed", t.start > today && `in ${diffDays(today, t.start)} days`, t.budget ? `${usd(spent)} of ${usd(t.budget)}` : spent ? usd(spent) : "no budget"].filter(Boolean).join(" · ");
          }}
          below={(t) => {
            const packing = store.all("packing").filter((p) => p.tripId === t.id);
            return (
              <div>
                <details><summary className="btn btn-quiet">Packing {packing.filter((p) => p.packed).length}/{packing.length}</summary>
                  <Collection type="packing" reorder items={packing} defaults={{ tripId: t.id }} fields={[{ key: "title", label: "Item", required: true }]} addLabel="Add item" checked={(p) => p.packed} onToggle={(p) => store.put("packing", { packed: !p.packed }, p.id)} />
                </details>
                <details><summary className="btn btn-quiet">Costs</summary>
                  <Collection type="tripcost" items={store.all("tripcost").filter((c) => c.tripId === t.id)} defaults={{ tripId: t.id }} addLabel="Add cost" fields={[{ key: "title", label: "What", required: true }, { key: "amount", label: "Amount", type: "number", required: true }]} sub={(c) => usd(c.amount)} />
                </details>
              </div>
            );
          }} />
      </Card>
    </Page>
  );
}

export function Vision() {
  const store = useStore();
  const photos = store.all("photo");
  const [busy, setBusy] = useState("");
  return (
    <Page title="Vision board" sub="The first five show on Home.">
      <Card>
        <label className="flex flex-col gap-1"><span className="muted text-sm">Add photos</span>
          <input type="file" accept="image/*" multiple className="input" onChange={async (e) => {
            const files = [...(e.target.files ?? [])]; e.target.value = ""; setBusy("Adding…");
            try {
              const shrunk: string[] = []; for (const f of files) shrunk.push(await shrinkPhoto(f));
              store.batch("Add photos", () => shrunk.forEach((photo, i) => store.put("photo", { photo, order: photos.length + i })));
              setBusy("");
            } catch { setBusy("That file is not a photo this device can read."); }
          }} />
        </label>
        {busy && <p role="status" className="mt-2">{busy}</p>}
      </Card>
      {!!photos.length && <div className="columns-2 gap-3 md:columns-3">{photos.filter((p) => !p.hidden).map((p) => <figure key={p.id} className="mb-3 break-inside-avoid"><img src={p.photo} alt={p.caption ?? ""} className="w-full rounded-2xl" />{p.caption && <figcaption className="muted text-sm">{p.caption}</figcaption>}</figure>)}</div>}
      {!!photos.length && <Card title="Arrange"><Collection type="photo" reorder hideable addLabel="Add with caption" fields={[{ key: "photo", label: "Photo", type: "photo", required: true }, { key: "caption", label: "Caption" }]}
        title={(p) => <span className="flex items-center gap-3"><img src={p.photo} alt="" className="h-12 w-12 rounded-lg object-cover" />{p.caption || "Photo"}</span>} /></Card>}
    </Page>
  );
}

export function Bucket() {
  const store = useStore(), today = useToday();
  const list = [...store.all("bucket")].sort((a, b) => Number(!!a.done) - Number(!!b.done) || (a.order ?? 0) - (b.order ?? 0));
  return (
    <Page title="Bucket list" sub={`${list.filter((b) => b.done).length} of ${list.length} done.`}>
      <Card><Collection type="bucket" items={list} fields={[{ key: "title", label: "Before I die, or sooner", required: true }, { key: "notes", label: "Notes", type: "textarea" }]} addLabel="Add to the list" empty="Nothing yet." reorder
        checked={(b) => b.done} onToggle={(b) => store.put("bucket", { done: !b.done, doneOn: b.done ? null : today }, b.id)} sub={(b) => [b.doneOn && `Done ${fmtDay(b.doneOn)}`, b.notes].filter(Boolean).join(" · ")} /></Card>
    </Page>
  );
}

export function Custom({ sectionKey, name }: { sectionKey: string; name: string }) {
  const store = useStore();
  return (
    <Page title={name}>
      <Card><Collection type="item" items={store.all("item").filter((i) => i.sectionKey === sectionKey)} defaults={{ sectionKey }} fields={[{ key: "title", label: "Title", required: true }, { key: "notes", label: "Notes", type: "textarea" }]} addLabel="Add" empty="Nothing here yet." reorder
        checked={(i) => i.done} onToggle={(i) => store.put("item", { done: !i.done }, i.id)} sub={(i) => i.notes} /></Card>
    </Page>
  );
}
