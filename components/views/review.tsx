"use client";
import { useState } from "react";
import { useStore, useToday } from "../app";
import { Button, Card, Empty, Page, Tabs } from "../ui";
import { Form } from "../editor";
import { GoalSummary, goalFields } from "./goals";
import { fmtDay, fmtMonth } from "@/lib/dates";
import { period, summary, type Period } from "@/lib/review";

export function ReviewView() {
  const store = useStore(), today = useToday();
  const [kind, setKind] = useState<Period["kind"]>("weekly");
  const [editing, setEditing] = useState<string | null>(null);
  const p = period(kind, today);
  const id = `review:${kind}:${p.key}`;
  const saved = store.get(id);
  const answers: Record<string, string> = saved?.answers ?? {};
  const decisions: Record<string, string> = saved?.decisions ?? {};
  const save = (patch: Record<string, any>) => store.put("review", { kind, period: p.key, ...patch }, id, "Review");
  const { wins, misses } = summary(store, p, today);
  const goals = store.all("goal").filter((g) => !g.dropped || decisions[g.id]);
  const left = goals.filter((g) => !decisions[g.id]).length;
  const past = store.all("review").filter((r) => r.done).sort((a, b) => String(b.period).localeCompare(String(a.period)));
  const label = (k: string, key: string) => (k === "weekly" ? `Week of ${fmtDay(key)}` : fmtMonth(key));
  return (
    <Page title="Review" sub={`${label(kind, p.key)}. Sunday morning, honest answers.`}>
      <Tabs value={kind} onChange={setKind} options={[["weekly", "Weekly"], ["monthly", "Monthly"]]} />
      <Card title="1. Wins">{wins.length ? <ul>{wins.map((w) => <li key={w} className="py-1">{w}</li>)}</ul> : <Empty>No wins recorded.</Empty>}</Card>
      <Card title="2. Misses">{misses.length ? <ul>{misses.map((w) => <li key={w} className="py-1">{w}</li>)}</ul> : <Empty>No misses.</Empty>}</Card>
      <Card title="3. Every goal: keep, change or drop">
        {!goals.length && <Empty>No goals to review.</Empty>}
        {goals.map((g) => (
          <div key={g.id} className="border-b border-line pb-3 last:border-0">
            <GoalSummary g={g} />
            <div className="flex gap-2">
              {["keep", "change", "drop"].map((d) => (
                <button key={d} type="button" aria-pressed={decisions[g.id] === d} className={`chip flex-1 capitalize ${decisions[g.id] === d ? "chip-on" : ""}`}
                  onClick={() => store.batch(`Goal: ${d}`, () => {
                    save({ decisions: { ...decisions, [g.id]: d } });
                    store.put("goal", { dropped: d === "drop" }, g.id);
                    setEditing(d === "change" ? g.id : null);
                  })}>{d}</button>
              ))}
            </div>
            {editing === g.id && <Form title="Change goal" fields={goalFields(store)} initial={g} onCancel={() => setEditing(null)} onSave={(v) => { store.put("goal", v, g.id, "Change goal"); setEditing(null); }} />}
          </div>
        ))}
      </Card>
      <Card title="4. Questions">
        {store.all("question").filter((q) => q.review === kind && !q.hidden).map((q) => (
          <label key={q.id} className="mb-3 flex flex-col gap-1"><span>{q.text}</span>
            <textarea className="input min-h-20" defaultValue={answers[q.id] ?? ""} key={id + q.id} onBlur={(e) => { if (e.target.value !== (answers[q.id] ?? "")) save({ answers: { ...(store.get(id)?.answers ?? {}), [q.id]: e.target.value } }); }} />
          </label>
        ))}
        <a className="btn btn-quiet" href="#/settings/questions">Edit questions</a>
      </Card>
      <Button tone="gold" disabled={left > 0} onClick={() => save({ done: true, wins, misses })}>
        {saved?.done ? "Review saved" : left ? `Decide on ${left} more goal${left === 1 ? "" : "s"}` : "Finish review"}
      </Button>
      {!!past.length && <Card title="Past reviews">{past.map((r) => (
        <details key={r.id} className="border-b border-line py-2 last:border-0"><summary className="min-h-11 cursor-pointer">{label(r.kind, r.period)}</summary>
          {[...(r.wins ?? []), ...(r.misses ?? [])].map((x: string) => <p key={x} className="muted text-sm">{x}</p>)}
          {Object.entries(r.answers ?? {}).map(([q, a]) => <p key={q} className="mt-2"><span className="muted text-sm">{store.get(q)?.text}</span><br />{String(a)}</p>)}
        </details>
      ))}</Card>}
    </Page>
  );
}
