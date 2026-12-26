"use client";
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const Card = ({ title, action, children, lit, note, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; lit?: boolean; note?: string; className?: string }) => (
  <section>
    {(title || action) && (
      <header className="group-head">
        <h2>{title}{note && <span className="ml-2 align-middle text-xs font-semibold uppercase tracking-wide text-gold">{note}</span>}</h2>
        {action}
      </header>
    )}
    <div className={`card ${lit ? "lit" : ""} ${className}`}>{children}</div>
  </section>
);

type Btn = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "gold" | "plain" | "quiet" | "danger" };
export const Button = ({ tone = "plain", className = "", ...p }: Btn) => <button type="button" {...p} className={`btn btn-${tone} ${className}`} />;

/** Large title that shrinks into a top bar as you scroll, as on iPhone. */
export function Page({ title, sub, action, back, children }: { title: string; sub?: string; action?: ReactNode; back?: [string, string]; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setSmall(!e.isIntersecting && e.boundingClientRect.top < 0));
    if (heading.current) seen.observe(heading.current);
    return () => seen.disconnect();
  }, []);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      {small && createPortal(<div className="navbar" aria-hidden>{title}</div>, document.body)}
      {back && <a className="back" href={`#/${back[0]}`}><svg viewBox="0 0 12 20" width="11" height="18" aria-hidden><path d="M10 2L2 10l8 8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>{back[1]}</a>}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 ref={heading} className="large-title">{title}</h1>{sub && <p className="muted mt-1">{sub}</p>}</div>
        {action}
      </div>
      {children}
    </div>
  );
}
export const Empty = ({ children }: { children: ReactNode }) => <p className="muted py-2">{children}</p>;

export function Check({ done, onClick, label, sub, side }: { done: boolean; onClick: () => void; label: string; sub?: string; side?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-b border-line last:border-0">
      <button type="button" className="flex min-h-14 flex-1 items-center gap-3 py-2 text-left" onClick={onClick} aria-pressed={done}>
        <span className={`tick ${done ? "on" : ""}`} aria-hidden>
          <svg viewBox="0 0 24 24" width="18" height="18"><path d="M5 13l4 4L19 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" pathLength="1" /></svg>
        </span>
        <span className="min-w-0"><span className={`block ${done ? "line-through opacity-60" : ""}`}>{label}</span>{sub && <span className="muted block text-sm">{sub}</span>}</span>
      </button>
      {side}
    </div>
  );
}

export function Ring({ value, color, size = 84, label }: { value: number | null; color: string; size?: number; label?: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => { const id = requestAnimationFrame(() => setShown(value ?? 0)); return () => cancelAnimationFrame(id); }, [value]);
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={label}>
      <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeOpacity=".14" strokeWidth="9" strokeDasharray={value === null ? "4 7" : undefined} />
      {value !== null && <circle className="ring-arc" cx="50" cy="50" r="42" fill="none" stroke={color} strokeWidth="9" strokeLinecap={shown ? "round" : "butt"} pathLength="100" strokeDasharray="100" strokeDashoffset={100 - shown} transform="rotate(-90 50 50)" />}
      <text x="50" y="57" textAnchor="middle" fill="currentColor" fontSize={value === null ? 26 : 22}>{value === null ? "–" : `${value}%`}</text>
    </svg>
  );
}

export const Bar = ({ pct, color = "var(--accent)" }: { pct: number; color?: string }) => (
  <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
    <div className="bar h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: color }} />
  </div>
);

export const Tabs = <T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) => (
  <div className="segmented" role="tablist">
    {options.map(([v, label]) => (
      <button key={v} type="button" role="tab" aria-selected={v === value} onClick={() => onChange(v)}>{label}</button>
    ))}
  </div>
);
