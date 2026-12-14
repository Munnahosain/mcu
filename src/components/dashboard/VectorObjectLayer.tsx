"use client";

import { useEffect, useRef, useState } from "react";
import { drawVectorObjects, type VectorObject, type VectorShapeKind } from "@/lib/typebox/document";

type Props = {
  width: number; height: number; zoom: number; objects: VectorObject[]; selectedId: string | null;
  tool: "select" | VectorShapeKind;
  onSelect: (id: string | null) => void;
  onChange: (objects: VectorObject[]) => void;
  onCommit: (objectsBefore: VectorObject[]) => void;
  onLegacyDragStart: () => void;
  onLegacyDragMove: (deltaX: number, deltaY: number) => void;
  onCreate: (type: VectorShapeKind, x: number, y: number, width: number, height: number) => void;
};

export default function VectorObjectLayer({ width, height, zoom, objects, selectedId, tool, onSelect, onChange, onCommit, onLegacyDragStart, onLegacyDragMove, onCreate }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ id: string; x: number; y: number; left: number; top: number; width: number; height: number; rotation: number; startAngle: number; mode: "move" | "resize" | "rotate"; before: VectorObject[] } | null>(null);
  const backgroundDragRef = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [cursor, setCursor] = useState("default");

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    drawVectorObjects(ctx, objects);
    const selected = objects.find((object) => object.id === selectedId && !object.hidden);
    if (selected) {
      ctx.save(); ctx.translate(selected.x + selected.width / 2, selected.y + selected.height / 2); ctx.rotate(selected.rotation * Math.PI / 180);
      ctx.strokeStyle = "#16c784"; ctx.lineWidth = 1 / zoom; ctx.setLineDash([5 / zoom, 3 / zoom]);
      ctx.strokeRect(-selected.width / 2, -selected.height / 2, selected.width, selected.height); ctx.setLineDash([]);
      const handle = 8 / zoom; ctx.fillStyle = "#f8fafc"; ctx.strokeStyle = "#16c784"; ctx.lineWidth = 1 / zoom;
      ctx.fillRect(selected.width / 2 - handle / 2, selected.height / 2 - handle / 2, handle, handle); ctx.strokeRect(selected.width / 2 - handle / 2, selected.height / 2 - handle / 2, handle, handle);
      ctx.beginPath(); ctx.moveTo(0, -selected.height / 2); ctx.lineTo(0, -selected.height / 2 - 18 / zoom); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -selected.height / 2 - 18 / zoom, 4 / zoom, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (draft) { ctx.save(); ctx.strokeStyle = "#16c784"; ctx.lineWidth = 1 / zoom; ctx.setLineDash([4 / zoom, 3 / zoom]); ctx.strokeRect(draft.x, draft.y, draft.width, draft.height); ctx.restore(); }
  }, [width, height, objects, selectedId, zoom, draft]);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / zoom, y: (event.clientY - rect.top) / zoom };
  };
  const getCursor = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool !== "select") return "crosshair";
    const p = point(event);
    const selected = objects.find((object) => object.id === selectedId && !object.hidden);
    if (selected) {
      const dx = p.x - (selected.x + selected.width / 2); const dy = p.y - (selected.y + selected.height / 2); const angle = selected.rotation * Math.PI / 180;
      const x = dx * Math.cos(angle) + dy * Math.sin(angle); const y = -dx * Math.sin(angle) + dy * Math.cos(angle);
      if (Math.abs(x) < 14 / zoom && Math.abs(y + selected.height / 2 + 18 / zoom) < 14 / zoom) return "grab";
      if (Math.abs(x - selected.width / 2) < 14 / zoom && Math.abs(y - selected.height / 2) < 14 / zoom) return "nwse-resize";
    }
    const hit = [...objects].reverse().some((object) => {
      if (object.hidden) return false;
      const dx = p.x - (object.x + object.width / 2); const dy = p.y - (object.y + object.height / 2); const angle = object.rotation * Math.PI / 180;
      const x = dx * Math.cos(angle) + dy * Math.sin(angle); const y = -dx * Math.sin(angle) + dy * Math.cos(angle);
      return Math.abs(x) <= Math.abs(object.width / 2) && Math.abs(y) <= Math.abs(object.height / 2);
    });
    return hit ? "grab" : "default";
  };
  const pointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = point(event);
    if (tool !== "select") { setCursor("crosshair"); setDraft({ x: p.x, y: p.y, width: 0, height: 0 }); return; }
    const target = [...objects].reverse().find((o) => {
      if (o.hidden) return false;
      if (o.id === selectedId) {
        const cx = o.x + o.width / 2; const cy = o.y + o.height / 2; const angle = o.rotation * Math.PI / 180;
        const dx = p.x - cx; const dy = p.y - cy; const lx = dx * Math.cos(angle) + dy * Math.sin(angle); const ly = -dx * Math.sin(angle) + dy * Math.cos(angle);
        if (Math.abs(lx) < 14 / zoom && Math.abs(ly + o.height / 2 + 18 / zoom) < 14 / zoom) return true;
      }
      const dx = p.x - (o.x + o.width / 2); const dy = p.y - (o.y + o.height / 2); const angle = o.rotation * Math.PI / 180;
      const localX = dx * Math.cos(angle) + dy * Math.sin(angle); const localY = -dx * Math.sin(angle) + dy * Math.cos(angle);
      return Math.abs(localX) <= Math.abs(o.width / 2) && Math.abs(localY) <= Math.abs(o.height / 2);
    });
    onSelect(target?.id ?? null);
    if (!target) { backgroundDragRef.current = p; onLegacyDragStart(); return; }
    if (!target || target.locked) return;
    const cx = target.x + target.width / 2; const cy = target.y + target.height / 2;
    const angle = target.rotation * Math.PI / 180; const dx = p.x - cx; const dy = p.y - cy;
    const localX = dx * Math.cos(angle) + dy * Math.sin(angle); const localY = -dx * Math.sin(angle) + dy * Math.cos(angle);
    const near = (a: number, b: number) => Math.abs(a - b) < 14 / zoom;
    const mode = target.id === selectedId && near(localX, 0) && near(localY, -target.height / 2 - 18 / zoom) ? "rotate"
      : target.id === selectedId && near(localX, target.width / 2) && near(localY, target.height / 2) ? "resize" : "move";
    dragRef.current = { id: target.id, x: p.x, y: p.y, left: target.x, top: target.y, width: target.width, height: target.height, rotation: target.rotation, startAngle: Math.atan2(p.y - cy, p.x - cx), mode, before: objects };
  };
  const pointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const p = point(event);
    if (!dragRef.current && !backgroundDragRef.current && !draft) setCursor(getCursor(event));
    if (draft) setDraft((d) => d ? { ...d, width: p.x - d.x, height: p.y - d.y } : null);
    if (backgroundDragRef.current && tool === "select") onLegacyDragMove(p.x - backgroundDragRef.current.x, p.y - backgroundDragRef.current.y);
    const drag = dragRef.current;
    if (!drag) return;
    onChange(objects.map((o) => {
      if (o.id !== drag.id) return o;
      if (drag.mode === "rotate") return { ...o, rotation: drag.rotation + (Math.atan2(p.y - (drag.top + drag.height / 2), p.x - (drag.left + drag.width / 2)) - drag.startAngle) * 180 / Math.PI };
      if (drag.mode === "resize") return { ...o, width: Math.max(8, drag.width + p.x - drag.x), height: Math.max(8, drag.height + p.y - drag.y) };
      return { ...o, x: drag.left + p.x - drag.x, y: drag.top + p.y - drag.y };
    }));
  };
  const pointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (draft && tool !== "select") {
      const p = point(event); const x = Math.min(draft.x, p.x); const y = Math.min(draft.y, p.y);
      const w = Math.abs(p.x - draft.x) || 1; const h = Math.abs(p.y - draft.y) || 1;
      onCreate(tool, x, y, w, h); setDraft(null);
    }
    if (dragRef.current) onCommit(dragRef.current.before);
    dragRef.current = null;
    backgroundDragRef.current = null;
    setCursor(tool === "select" ? "default" : "crosshair");
  };
  return <canvas ref={canvasRef} aria-label="Vector object canvas" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} onPointerLeave={() => { if (!dragRef.current) setCursor(tool === "select" ? "default" : "crosshair"); }} className="absolute inset-0 touch-none" style={{ width: width * zoom, height: height * zoom, cursor, pointerEvents: tool !== "select" || objects.length > 0 ? "auto" : "none" }} />;
}
