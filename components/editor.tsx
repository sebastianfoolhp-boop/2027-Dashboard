"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useStore } from "./app";
import { Button, Empty } from "./ui";
import type { Item } from "@/lib/store";

export type Field = {
  key: string; label: string;
  type?: "text" | "number" | "date" | "month" | "time" | "textarea" | "select" | "checkbox" | "color" | "photo" | "freq";
  options?: [string, string][]; required?: boolean; hint?: string;
};

/** Shrinks a photo so it syncs quickly and still fits the free database. */
export async function shrinkPhoto(file: File, max = 1200): Promise<string> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.78);
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export function FreqInput({ value, onChange }: { value: any; onChange: (v: any) => void }) {
  const kind = value?.kind ?? "";
  return (
    <div className="flex flex-col gap-2">
      <select className="input" aria-label="How often" value={kind} onChange={(e) => {
        const k = e.target.value;
        onChange(!k ? null : k === "daily" ? { kind: k } : k === "weekly" ? { kind: k, times: "" } : { kind: k, days: [] });
      }}>
        <option value="">Choose how often</option><option value="daily">Every day</option>
        <option value="weekly">A number of times a week</option><option value="weekdays">On certain days</option>
      </select>
      {kind === "weekly" && <input className="input" type="number" inputMode="numeric" min={1} max={7} aria-label="Times a week" placeholder="Times a week" value={value.times} onChange={(e) => onChange({ kind, times: e.target.value === "" ? "" : Math.min(7, Math.max(1, Number(e.target.value))) })} />}
      {kind === "weekdays" && <div className="flex flex-wrap gap-1">{DAYS.map((d, i) => {
        const on = value.days.includes(i + 1);
        return <button type="button" key={d} aria-pressed={on} className={`chip ${on ? "chip-on" : ""}`} onClick={() => onChange({ kind, days: on ? value.days.filter((x: number) => x !== i + 1) : [...value.days, i + 1].sort() })}>{d}</button>;
      })}</div>}
    </div>
  );
}
export const cleanFreq = (f: any) => !f || (f.kind === "weekly" && !f.times) || (f.kind === "weekdays" && !f.days.length) ? null : f;

export function FieldInput({ field: f, value, onChange }: { field: Field; value: any; onChange: (v: any) => void }) {
  if (f.type === "freq") return <FreqInput value={value} onChange={onChange} />;
  if (f.type === "textarea") return <textarea className="input min-h-24" value={value ?? ""} onChange={(e) => onChange(e.target.value)} required={f.required} />;
  if (f.type === "select") return (
    <select className="input" value={value ?? ""} onChange={(e) => onChange(e.target.value)} required={f.required}>
      <option value="">{f.required ? "Choose" : "None"}</option>
      {f.options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
  if (f.type === "checkbox") return <input type="checkbox" className="h-7 w-7 accent-[var(--accent)]" checked={!!value} onChange={(e) => onChange(e.target.checked)} />;
  if (f.type === "photo") return (
    <div className="flex items-center gap-3">
      {value && <img src={value} alt="" className="h-20 w-20 rounded-xl object-cover" />}
      <input type="file" accept="image/*" className="input" onChange={async (e) => { const file = e.target.files?.[0]; if (file) onChange(await shrinkPhoto(file)); }} />
    </div>
  );
  return <input className="input" type={f.type ?? "text"} step={f.type === "number" ? "any" : undefined} inputMode={f.type === "number" ? "decimal" : undefined}
    value={value ?? ""} required={f.required} onChange={(e) => onChange(f.type === "number" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value)} />;
}

type FormProps = { fields: Field[]; initial: Record<string, any>; onSave: (v: Record<string, any>) => void; onCancel?: () => void; saveLabel?: string; title?: string; extra?: ReactNode };

/** With a cancel action it slides up as an iOS sheet; without one it sits in the page. */
export function Form({ fields, initial, onSave, onCancel, saveLabel = "Save", title = "Edit", extra }: FormProps) {
  const [v, setV] = useState<Record<string, any>>(initial);
  const sheet = !!onCancel;
  useEffect(() => {
    if (!sheet) return;
    const esc = (k: KeyboardEvent) => { if (k.key === "Escape") onCancel!(); };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", esc);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", esc); };
  }, [sheet, onCancel]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const out: Record<string, any> = {};
    for (const f of fields) out[f.key] = f.type === "freq" ? cleanFreq(v[f.key]) : v[f.key] ?? (f.type === "checkbox" ? false : null);
    onSave(out);
  };
  const inputs = fields.map((f) => (
    <label key={f.key} className={f.type === "checkbox" ? "flex items-center justify-between gap-3" : "flex flex-col gap-1"}>
      <span className="muted text-sm">{f.label}</span>
      <FieldInput field={f} value={v[f.key]} onChange={(x) => setV((old) => ({ ...old, [f.key]: x }))} />
      {f.hint && <span className="muted text-xs">{f.hint}</span>}
    </label>
  ));
  if (!sheet) return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {inputs}
      <button type="submit" className="btn btn-gold">{saveLabel}</button>
    </form>
  );
  return createPortal(
    <div className="scrim" onClick={(e) => { if (e.target === e.currentTarget) onCancel!(); }}>
      <form onSubmit={submit} className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-bar">
          <button type="button" className="btn btn-quiet justify-self-start" onClick={onCancel}>Cancel</button>
          <strong className="truncate">{title}</strong>
          <button type="submit" className="btn btn-quiet justify-self-end font-semibold">{saveLabel}</button>
        </div>
        <div className="flex flex-col gap-4 overflow-y-auto p-4">{inputs}{extra}</div>
      </form>
    </div>,
    document.body,
  );
}

export function move(store: ReturnType<typeof useStore>, list: Item[], i: number, by: number) {
  const next = [...list];
  const [x] = next.splice(i, 1);
  next.splice(i + by, 0, x);
  store.batch("Reorder", () => next.forEach((it, order) => store.put(it.type, { order }, it.id)));
}

type ListProps = {
  type: string; fields: Field[]; items?: Item[]; defaults?: Record<string, any>; addLabel: string; empty?: string;
  title?: (i: Item) => ReactNode; sub?: (i: Item) => ReactNode; below?: (i: Item) => ReactNode;
  reorder?: boolean; hideable?: boolean; locked?: (i: Item) => boolean; onToggle?: (i: Item) => void; checked?: (i: Item) => boolean;
};

/** Add, edit, reorder, hide and delete any kind of record. Every section is built on this. */
export function Collection({ type, fields, items, defaults = {}, addLabel, empty, title, sub, below, reorder, hideable, locked, onToggle, checked }: ListProps) {
  const store = useStore();
  const list = items ?? store.all(type);
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div>
      {!list.length && empty && <Empty>{empty}</Empty>}
      {list.map((it, i) => editing === it.id ? (
        <Form key={it.id} title="Edit" fields={fields} initial={it} onCancel={() => setEditing(null)} onSave={(v) => { store.put(type, v, it.id, "Edit"); setEditing(null); }}
          extra={<div className="flex flex-wrap gap-2">
            {reorder && i > 0 && <Button onClick={() => move(store, list, i, -1)}>Move up</Button>}
            {reorder && i < list.length - 1 && <Button onClick={() => move(store, list, i, 1)}>Move down</Button>}
            {hideable && !locked?.(it) && <Button onClick={() => store.put(type, { hidden: !it.hidden }, it.id, it.hidden ? "Show" : "Hide")}>{it.hidden ? "Show" : "Hide"}</Button>}
            {!locked?.(it) && <Button tone="danger" className="w-full" onClick={() => { store.remove(it.id); setEditing(null); }}>Delete</Button>}
          </div>} />
      ) : (
        <div key={it.id} className={`border-b border-line py-2 last:border-0 ${it.hidden ? "opacity-50" : ""}`}>
          <div className="flex items-center gap-2">
            {onToggle && <button type="button" className="p-2" aria-label={checked?.(it) ? "Mark not done" : "Mark done"} aria-pressed={!!checked?.(it)} onClick={() => onToggle(it)}><span className={`tick ${checked?.(it) ? "on" : ""}`}><svg viewBox="0 0 24 24" width="18" height="18"><path d="M5 13l4 4L19 7" fill="none" stroke="currentColor" strokeWidth="3" pathLength="1" /></svg></span></button>}
            <div className="min-w-0 flex-1">
              <div className="break-words">{title ? title(it) : it.title ?? it.name}{it.hidden ? " (hidden)" : ""}</div>
              {sub && <div className="muted text-sm">{sub(it)}</div>}
            </div>
            <Button tone="quiet" onClick={() => setEditing(it.id)}>Edit</Button>
          </div>
          {below?.(it)}
        </div>
      ))}
      {editing === "new" ? (
        <Form title={addLabel} fields={fields} initial={defaults} onCancel={() => setEditing(null)} onSave={(v) => { store.put(type, { order: list.length, ...defaults, ...v }, undefined, "Add"); setEditing(null); }} />
      ) : null}
      {editing !== "new" && <Button tone="quiet" className="add-row" onClick={() => setEditing("new")}>{addLabel}</Button>}
    </div>
  );
}
