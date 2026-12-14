"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { itemId, payForDownload } from "@/lib/feature-credits";
import { type DetectOptions, type ParsedLogo, type RenderOptions, detectConstruction } from "@/lib/logo-construction/engine";
import type { ParseStatus } from "@/lib/logo-construction/useParsedLogo";
import { frameDataUrl, planReveal, revealFrame, REVEAL_PRESETS, type RevealPresetId } from "@/lib/grid-reveal";
import { encodeFrames } from "@/lib/frame-encode";
import { CollapsibleSection, CompactSidebarSlider } from "./StudioControls";
import StudioShell, { EmptyLogoPrompt, downloadHref } from "./StudioShell";

const ACCENTS = ["#2F6BFF", "#E5484D", "#12A594", "#F59E0B", "#8E4EC6", "#111111"];

export default function GridRevealView({ parsed, status, error, hasLogo, detect, render, onUploadClick, modeSwitch, logoSection }: {
  parsed: ParsedLogo | null;
  status: ParseStatus;
  error: string | null;
  hasLogo: boolean;
  detect: DetectOptions;
  render: RenderOptions;
  onUploadClick: () => void;
  modeSwitch: ReactNode;
  logoSection: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const toggle = (name: string) => setCollapsed((p) => ({ ...p, [name]: !p[name] }));
  const [look, setLook] = useState({ style: render.style, background: render.background === "transparent" ? "light" : render.background, accent: render.accent });
  const [preset, setPreset] = useState<RevealPresetId>("classic");
  const [duration, setDuration] = useState(3);
  const [hold, setHold] = useState(1);
  const [fps, setFps] = useState(24);
  const [size, setSize] = useState(1080);
  const [playing, setPlaying] = useState(true);
  const [t, setT] = useState(1);
  const [busy, setBusy] = useState("");
  const stageRef = useRef<HTMLDivElement>(null);

  const plan = useMemo(() => {
    if (!parsed) return null;
    const opts: RenderOptions = { ...render, style: look.style, background: look.background, accent: look.accent };
    return planReveal(parsed, detectConstruction(parsed, detect), opts);
  }, [parsed, detect, render, look]);

  const total = duration + hold;

  // live preview loop
  useEffect(() => {
    if (!playing || !plan) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const sec = ((now - start) / 1000) % (total + 0.8);
      setT(Math.min(1, sec / duration));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, plan, duration, total]);

  useEffect(() => {
    if (stageRef.current && plan) stageRef.current.innerHTML = revealFrame(plan, t, preset);
  }, [plan, t, preset]);

  const exportAs = async (format: "gif" | "mp4") => {
    if (!plan) return;
    setPlaying(false);
    try {
      if (!(await payForDownload("bento_generation", [itemId("grid-reveal", plan, preset)]))) return;
      const count = Math.max(2, Math.round(total * fps));
      const frames: Blob[] = [];
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      const scale = Math.min(size / plan.view.w, size / plan.view.h);
      const w = plan.view.w * scale;
      const h = plan.view.h * scale;
      for (let i = 0; i < count; i++) {
        setBusy(`Rendering frames ${i + 1} / ${count}`);
        const p = Math.min(1, (i / fps) / duration);
        const img = new Image();
        img.src = frameDataUrl(plan, p, preset);
        await img.decode();
        ctx.fillStyle = plan.background ?? "#FFFFFF";
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/png"));
        if (!blob) throw new Error("Frame failed");
        frames.push(blob);
      }
      setBusy("Encoding… (first run downloads the encoder)");
      const out = await encodeFrames(frames, fps, format, (pr) => setBusy(`Encoding ${Math.round(pr * 100)}%`));
      const url = URL.createObjectURL(out);
      downloadHref(url, `grid-reveal.${format}`);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      alert("Export failed.");
    } finally {
      setBusy("");
      setPlaying(true);
    }
  };

  return (
    <StudioShell
      modeSwitch={modeSwitch}
      subtitle="Construction grid reveal animation"
      exportDisabled={!plan}
      isExporting={!!busy}
      exportOptions={[{ label: "MP4", onClick: () => exportAs("mp4") }, { label: "GIF", onClick: () => exportAs("gif") }]}
      canvas={
        <div className="flex min-h-[360px] w-full flex-col items-center justify-center gap-3">
          {plan ? (
            <>
              <div
                ref={stageRef}
                className="overflow-hidden rounded-[12px] border border-[var(--s-outline-variant)] shadow-[0_24px_60px_rgba(0,0,0,0.12)] [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
                style={{ width: Math.min(640, (480 * plan.view.w) / plan.view.h) }}
              />
              <div className="flex w-full max-w-[640px] items-center gap-3">
                <button type="button" className="studio-hbtn" onClick={() => setPlaying((p) => !p)}>{playing ? "Pause" : "Play"}</button>
                <input type="range" min={0} max={1000} value={Math.round(t * 1000)} aria-label="Timeline" className="w-full"
                  onChange={(e) => { setPlaying(false); setT(Number(e.target.value) / 1000); }} />
              </div>
              {busy && <p className="studio-hud-label">{busy}</p>}
            </>
          ) : status === "tracing" ? (
            <p className="text-[13px] text-[var(--s-on-surface-variant)]">Tracing your logo into vectors…</p>
          ) : status === "error" ? (
            <p className="text-[13px] text-red-500">{error}</p>
          ) : !hasLogo ? (
            <EmptyLogoPrompt onUploadClick={onUploadClick} note="SVG works best. PNG/JPG is traced automatically." />
          ) : null}
        </div>
      }
    >
      {logoSection}
      {hasLogo && (
        <>
          <CollapsibleSection title="Animation" isCollapsed={!!collapsed["Animation"]} onToggle={() => toggle("Animation")}>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(REVEAL_PRESETS) as RevealPresetId[]).map((id) => (
                <button key={id} type="button" onClick={() => { setPreset(id); setT(0); setPlaying(true); }}
                  className={`rounded-[10px] border px-2 py-2 text-[12px] transition-colors ${preset === id ? "border-primary bg-[var(--s-surface-container-high)] text-[var(--s-on-surface)]" : "border-[var(--s-outline-variant)] text-[var(--s-on-surface-variant)]"}`}>
                  {REVEAL_PRESETS[id].label}
                </button>
              ))}
            </div>
          </CollapsibleSection>
          <CollapsibleSection title="Timing" isCollapsed={!!collapsed["Timing"]} onToggle={() => toggle("Timing")}>
            <div className="space-y-5">
              <CompactSidebarSlider label="Draw time (s)" value={duration} min={1} max={8} step={0.5} onChange={setDuration} />
              <CompactSidebarSlider label="Hold end (s)" value={hold} min={0} max={3} step={0.5} onChange={setHold} />
              <SegmentedToggle<string>
                options={[{ id: "12", label: "12 fps" }, { id: "24", label: "24 fps" }, { id: "30", label: "30 fps" }]}
                value={String(fps)}
                onChange={(v) => setFps(Number(v))}
                size="md" className="w-full" ariaLabel="Frame rate"
              />
              <SegmentedToggle<string>
                options={[{ id: "720", label: "720 px" }, { id: "1080", label: "1080 px" }]}
                value={String(size)}
                onChange={(v) => setSize(Number(v))}
                size="md" className="w-full" ariaLabel="Output size"
              />
            </div>
          </CollapsibleSection>
          <CollapsibleSection title="Look" isCollapsed={!!collapsed["Look"]} onToggle={() => toggle("Look")}>
            <div className="space-y-5">
              <SegmentedToggle<"clean" | "pencil">
                options={[{ id: "clean", label: "Clean" }, { id: "pencil", label: "Pencil sketch" }]}
                value={look.style}
                onChange={(v) => setLook((l) => ({ ...l, style: v }))}
                size="md" className="w-full" ariaLabel="Style"
              />
              <SegmentedToggle<"light" | "dark">
                options={[{ id: "light", label: "Light" }, { id: "dark", label: "Dark" }]}
                value={look.background as "light" | "dark"}
                onChange={(v) => setLook((l) => ({ ...l, background: v }))}
                size="md" className="w-full" ariaLabel="Background"
              />
              {look.style === "clean" && (
                <div className="flex items-center gap-2">
                  {ACCENTS.map((c) => (
                    <button key={c} type="button" aria-label={c} onClick={() => setLook((l) => ({ ...l, accent: c }))}
                      className={`h-6 w-6 rounded-full border-2 transition-transform ${look.accent === c ? "scale-110 border-primary" : "border-transparent"}`} style={{ backgroundColor: c }} />
                  ))}
                </div>
              )}
              <p className="studio-hud-label !whitespace-normal">Detection and layers come from the Logo Grid tab.</p>
            </div>
          </CollapsibleSection>
        </>
      )}
    </StudioShell>
  );
}
