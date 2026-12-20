"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Star } from "@/components/ui/kit-icons";
import { Design, POSITIONS, Pos, designFor, renderDesign } from "@/lib/auraForge/render";
import { toDataUrl } from "@/lib/auraForge/export";

export const Label = ({ children }: { children: React.ReactNode }) => (
  <span className="block text-[13px] font-medium text-[var(--text-secondary)]">{children}</span>
);

export const Group = ({ label, children }: { label?: string; children: React.ReactNode }) => (
  <div className="space-y-2">
    {label && <Label>{label}</Label>}
    {children}
  </div>
);

export const Divider = ({ title }: { title: string }) => (
  <div className="flex items-center gap-3 pt-1">
    <span className="text-[12.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{title}</span>
    <span className="h-px flex-1 bg-[var(--card-border)]" />
  </div>
);

export function Select<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { id: T; label: string }[]; label: string }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className="h-10 w-full rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-3 text-[13px] text-foreground outline-none focus-visible:border-primary"
    >
      {options.map((o) => (
        <option key={o.id} value={o.id}>{o.label}</option>
      ))}
    </select>
  );
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`h-8 rounded-lg border px-3 text-[12.5px] font-medium transition-colors ${active ? "border-[var(--text-muted)] bg-[var(--hover-bg)] text-foreground" : "border-[var(--card-border)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]"}`}>
      {children}
    </button>
  );
}

export function PrimaryButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-[14px] font-bold text-[var(--brand-ink,#071b17)] transition hover:brightness-105 disabled:opacity-50">
      {children}
    </button>
  );
}

export function OutlineButton({ onClick, disabled, children, title }: { onClick: () => void; disabled?: boolean; children: React.ReactNode; title?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={title} className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--card-border)] text-[13px] font-semibold text-foreground transition-colors hover:bg-[var(--hover-bg)] disabled:opacity-50">
      {children}
    </button>
  );
}

/** 3×3 position picker. */
export function PositionGrid({ value, onChange, label }: { value: Pos; onChange: (p: Pos) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="grid h-[88px] w-[88px] grid-cols-3 gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] p-1.5">
      {POSITIONS.map((p) => (
        <button key={p} type="button" aria-label={`${label} ${p}`} aria-pressed={value === p} onClick={() => onChange(p)} className="flex items-center justify-center rounded-md hover:bg-[var(--hover-bg)]">
          <span className={`block rounded-full transition-all ${value === p ? "h-3 w-3 bg-primary" : "h-1.5 w-1.5 bg-[var(--text-muted)] opacity-60"}`} />
        </button>
      ))}
    </div>
  );
}

/** Number box that only commits on Enter / blur, so typing "1080" never gets clamped halfway. */
/** Remount with key={value} when the value changes from outside. */
export function CommitNumber({ label, prefix, value, min, max, onCommit }: { label: string; prefix: string; value: number; min: number; max: number; onCommit: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  const commit = () => {
    const n = Number(text);
    if (!Number.isFinite(n) || text.trim() === "") {
      setText(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, Math.round(n)));
    setText(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };
  return (
    <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-3 focus-within:border-primary">
      <span className="font-mono text-[13px] text-[var(--text-muted)]">{prefix}</span>
      <input
        inputMode="numeric"
        aria-label={label}
        value={text}
        onChange={(e) => setText(e.target.value.replace(/[^0-9]/g, ""))}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="w-full min-w-0 !h-auto !appearance-none !rounded-none !border-0 !bg-transparent !p-0 text-right font-mono text-[13px] font-semibold !shadow-none outline-none !ring-0"
      />
    </label>
  );
}

/** Renders only once scrolled into view; keeps the 100+ template grid cheap. */
export function Thumb({ design, w = 360, h = 240 }: { design: Design; w?: number; h?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setSeen(true);
        io.disconnect();
      }
    }, { rootMargin: "200px" });
    io.observe(node);
    return () => io.disconnect();
  }, []);
  const src = useMemo(() => (seen ? toDataUrl(renderDesign({ ...design, text: { ...design.text, on: false }, logo: { ...design.logo, src: null } }, w, h)) : ""), [seen, design, w, h]);
  return (
    <div ref={ref} className="h-full w-full bg-[var(--input-bg)]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" className="h-full w-full object-cover" draggable={false} />}
    </div>
  );
}

export function TemplateThumb({ templateId, index, w = 360, h = 240 }: { templateId: string; index: number; w?: number; h?: number }) {
  const design = useMemo(() => designFor(templateId, 1000 + index * 31), [templateId, index]);
  return <Thumb design={design} w={w} h={h} />;
}

export function StarButton({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`!absolute right-1.5 top-1.5 flex !h-7 !w-7 items-center justify-center rounded-lg bg-black/45 backdrop-blur transition-opacity ${on ? "text-primary opacity-100" : "text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100"}`}
    >
      <Star className="h-4 w-4" fill={on ? "currentColor" : "none"} />
    </button>
  );
}
