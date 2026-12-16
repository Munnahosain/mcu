"use client";

import { useEffect, useRef, useState } from "react";
import { insertNode, isCorner, nearestOnSub, removeNode, smoothNode, subToContour, withSubs, worldSubs, type WorldNode, type WorldSub } from "@/lib/typebox/paths";
import { pathData } from "@/lib/typebox/vector";
import { snapBox, snapPoint, snapTargets, type Guide, type SnapLine, type SnapSettings } from "@/lib/typebox/snap";
import { expandGroups, objectBounds, objectsInRect, type Box } from "@/lib/typebox/paths";
import { drawVectorObjects, type VectorObject, type VectorShapeKind } from "@/lib/typebox/document";

type Props = {
  width: number; height: number; zoom: number; objects: VectorObject[]; selectedId: string | null; selectedIds: string[];
  tool: "select" | "pen" | "node" | VectorShapeKind;
  onSelect: (id: string | null, additive?: boolean) => void;
  onChange: (objects: VectorObject[]) => void;
  onCommit: (objectsBefore: VectorObject[]) => void;
  onLegacyDragStart: () => void;
  onLegacyDragMove: (deltaX: number, deltaY: number) => void;
  onCreate: (type: VectorShapeKind, x: number, y: number, width: number, height: number) => void;
  onCreatePath: (subs: WorldSub[]) => void;
  onSelectIds: (ids: string[]) => void;
  snap: SnapSettings;
  onGuides: (guides: Guide[]) => void;
};

export default function VectorObjectLayer({ width, height, zoom, objects, selectedId, selectedIds, tool, onSelect, onChange, onCommit, onLegacyDragStart, onLegacyDragMove, onCreate, onCreatePath, onSelectIds, snap, onGuides }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ id: string; x: number; y: number; left: number; top: number; width: number; height: number; rotation: number; startAngle: number; mode: "move" | "resize" | "rotate"; before: VectorObject[]; others: Map<string, { x: number; y: number }>; box: Box } | null>(null);
  const backgroundDragRef = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [cursor, setCursor] = useState("default");
  const [penNodes, setPenNodes] = useState<WorldNode[]>([]);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const penDragRef = useRef<number | null>(null);
  const guideDragRef = useRef<number | null>(null);
  const marqueeRef = useRef<{ x0: number; y0: number; base: string[] } | null>(null);
  const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [snapLines, setSnapLines] = useState<SnapLine[]>([]);
  const targetsFor = (exclude: string[]) => snapTargets(objects, exclude, snap);
  const snapped = (p: { x: number; y: number }) => snap.on ? snapPoint(p, targetsFor([]), snap.grid, 6 / zoom) : p;
  const nodeDragRef = useRef<{ subs: WorldSub[]; sub: number; index: number; part: "p" | "i" | "o"; before: VectorObject[]; id: string; moved: boolean } | null>(null);
  const idle = tool === "select" || tool === "node" ? "default" : "crosshair";
  const editable = tool === "node" ? objects.find((object) => object.id === selectedId && object.type === "path" && !object.hidden && !object.locked) : undefined;

  const finishPen = (closed: boolean) => {
    if (penNodes.length >= 2) onCreatePath([{ nodes: penNodes, closed: closed && penNodes.length > 2 }]);
    setPenNodes([]);
    penDragRef.current = null;
  };

  useEffect(() => {
    if (tool !== "pen") { setPenNodes([]); return; }
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement | null)?.matches("input, textarea, select")) return;
      if (event.key === "Escape") setPenNodes([]);
      if (event.key === "Enter" && penNodes.length >= 2) { event.preventDefault(); onCreatePath([{ nodes: penNodes, closed: false }]); setPenNodes([]); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tool, penNodes, onCreatePath]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    drawVectorObjects(ctx, objects);
    for (const object of objects) {
      if (object.id === selectedId || !selectedIds.includes(object.id) || object.hidden) continue;
      ctx.save(); ctx.translate(object.x + object.width / 2, object.y + object.height / 2); ctx.rotate(object.rotation * Math.PI / 180);
      ctx.strokeStyle = "#16c784"; ctx.lineWidth = 1 / zoom; ctx.setLineDash([3 / zoom, 3 / zoom]);
      ctx.strokeRect(-object.width / 2, -object.height / 2, object.width, object.height); ctx.restore();
    }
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
    const marks = (subs: WorldSub[], handles: boolean) => {
      const size = 7 / zoom;
      ctx.save(); ctx.lineWidth = 1 / zoom; ctx.strokeStyle = "#16c784";
      for (const sub of subs) for (const n of sub.nodes) {
        if (handles && !isCorner(n)) {
          ctx.beginPath(); ctx.moveTo(n.i[0], n.i[1]); ctx.lineTo(n.p[0], n.p[1]); ctx.lineTo(n.o[0], n.o[1]); ctx.stroke();
          ctx.fillStyle = "#16c784";
          for (const h of [n.i, n.o]) { ctx.beginPath(); ctx.arc(h[0], h[1], 3.5 / zoom, 0, Math.PI * 2); ctx.fill(); }
        }
        ctx.fillStyle = "#f8fafc"; ctx.fillRect(n.p[0] - size / 2, n.p[1] - size / 2, size, size); ctx.strokeRect(n.p[0] - size / 2, n.p[1] - size / 2, size, size);
      }
      ctx.restore();
    };
    if (editable) marks(worldSubs(editable), true);
    if (tool === "pen" && penNodes.length) {
      const preview = [...penNodes];
      if (hover) preview.push({ p: [hover.x, hover.y], i: [hover.x, hover.y], o: [hover.x, hover.y] });
      ctx.save(); ctx.strokeStyle = "#16c784"; ctx.lineWidth = 1.5 / zoom;
      ctx.stroke(new Path2D(pathData([subToContour({ nodes: preview, closed: false })], true)));
      ctx.restore();
      marks([{ nodes: penNodes, closed: false }], true);
    }
    if (marquee) {
      ctx.save(); ctx.fillStyle = "rgba(22,199,132,0.10)"; ctx.strokeStyle = "#16c784"; ctx.lineWidth = 1 / zoom; ctx.setLineDash([4 / zoom, 3 / zoom]);
      ctx.fillRect(Math.min(marquee.x0, marquee.x1), Math.min(marquee.y0, marquee.y1), Math.abs(marquee.x1 - marquee.x0), Math.abs(marquee.y1 - marquee.y0));
      ctx.strokeRect(Math.min(marquee.x0, marquee.x1), Math.min(marquee.y0, marquee.y1), Math.abs(marquee.x1 - marquee.x0), Math.abs(marquee.y1 - marquee.y0));
      ctx.restore();
    }
    ctx.save(); ctx.lineWidth = 1 / zoom;
    for (const g of snap.guides) { ctx.strokeStyle = "#06b6d4"; ctx.beginPath(); if (g.axis === "x") { ctx.moveTo(g.pos, 0); ctx.lineTo(g.pos, height); } else { ctx.moveTo(0, g.pos); ctx.lineTo(width, g.pos); } ctx.stroke(); }
    ctx.setLineDash([4 / zoom, 3 / zoom]); ctx.strokeStyle = "#ec4899";
    for (const g of snapLines) { ctx.beginPath(); if (g.axis === "x") { ctx.moveTo(g.pos, 0); ctx.lineTo(g.pos, height); } else { ctx.moveTo(0, g.pos); ctx.lineTo(width, g.pos); } ctx.stroke(); }
    if (snap.on && snap.grid > 0 && snap.grid * zoom >= 8) {
      ctx.setLineDash([]); ctx.fillStyle = "rgba(148,163,184,0.45)";
      for (let gx = 0; gx <= width; gx += snap.grid) for (let gy = 0; gy <= height; gy += snap.grid) ctx.fillRect(gx - 0.5 / zoom, gy - 0.5 / zoom, 1.5 / zoom, 1.5 / zoom);
    }
    ctx.restore();
    if (draft) { ctx.save(); ctx.strokeStyle = "#16c784"; ctx.lineWidth = 1 / zoom; ctx.setLineDash([4 / zoom, 3 / zoom]); ctx.strokeRect(draft.x, draft.y, draft.width, draft.height); ctx.restore(); }
  }, [width, height, marquee, snap, snapLines, objects, selectedId, selectedIds, zoom, draft, editable, tool, penNodes, hover]);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / zoom, y: (event.clientY - rect.top) / zoom };
  };
  const getCursor = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool !== "select" && tool !== "node") return "crosshair";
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
    const raw = point(event);
    const p = tool === "select" || tool === "node" ? raw : snapped(raw);
    if (tool !== "pen" && (tool === "select" || tool === "node")) {
      const gi = snap.guides.findIndex((g) => Math.abs((g.axis === "x" ? raw.x : raw.y) - g.pos) < 5 / zoom);
      if (gi >= 0) { guideDragRef.current = gi; return; }
    }
    if (tool === "pen") {
      if (event.detail >= 2) { finishPen(false); return; }
      const first = penNodes[0];
      if (first && penNodes.length > 2 && Math.hypot(p.x - first.p[0], p.y - first.p[1]) < 10 / zoom) { finishPen(true); return; }
      setPenNodes((nodes) => [...nodes, { p: [p.x, p.y], i: [p.x, p.y], o: [p.x, p.y] }]);
      penDragRef.current = penNodes.length;
      return;
    }
    if (editable) {
      const subs = worldSubs(editable);
      const near = (a: [number, number]) => Math.hypot(p.x - a[0], p.y - a[1]) < 9 / zoom;
      for (let si = 0; si < subs.length; si++) for (let ni = 0; ni < subs[si].nodes.length; ni++) {
        const n = subs[si].nodes[ni];
        const part = near(n.p) ? "p" : !isCorner(n) && near(n.o) ? "o" : !isCorner(n) && near(n.i) ? "i" : null;
        if (!part) continue;
        if (part === "p" && event.altKey) {
          // Alt click removes the point.
          subs[si] = removeNode(subs[si], ni);
          onCommit(objects);
          onChange(objects.map((o) => o.id === editable.id ? withSubs(o, subs) : o));
          return;
        }
        if (part === "p" && event.detail >= 2) {
          // Double click: switch between a corner and a smooth point.
          const toggled = isCorner(n) ? smoothNode(subs[si], ni) : { p: n.p, i: n.p, o: n.p };
          subs[si].nodes[ni] = toggled;
          onCommit(objects);
          onChange(objects.map((o) => o.id === editable.id ? withSubs(o, subs) : o));
          return;
        }
        nodeDragRef.current = { subs, sub: si, index: ni, part, before: objects, id: editable.id, moved: false };
        return;
      }
    }
    if (editable) {
      // A click on the outline adds a point there.
      const subs = worldSubs(editable);
      for (let si = 0; si < subs.length; si++) {
        const hit = nearestOnSub(subs[si], [p.x, p.y]);
        if (hit && hit.dist < 7 / zoom && hit.t > 0.02 && hit.t < 0.98) {
          subs[si] = insertNode(subs[si], hit.seg, hit.t);
          onCommit(objects);
          onChange(objects.map((o) => o.id === editable.id ? withSubs(o, subs) : o));
          return;
        }
      }
    }
    if (tool !== "select" && tool !== "node") { setCursor("crosshair"); setDraft({ x: p.x, y: p.y, width: 0, height: 0 }); return; }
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
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    if (!target) {
      // Empty space: drag a selection box. Alt drags the artwork underneath instead.
      if (event.altKey) { onSelect(null); backgroundDragRef.current = p; onLegacyDragStart(); return; }
      marqueeRef.current = { x0: p.x, y0: p.y, base: additive ? selectedIds : [] };
      if (!additive) onSelect(null);
      setMarquee({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
      return;
    }
    // Clicking something already selected keeps the selection so all of it can be dragged.
    if (!(target && selectedIds.length > 1 && selectedIds.includes(target.id) && !additive)) onSelect(target?.id ?? null, additive);
    if (additive) return;
    if (!target || target.locked) return;
    const cx = target.x + target.width / 2; const cy = target.y + target.height / 2;
    const angle = target.rotation * Math.PI / 180; const dx = p.x - cx; const dy = p.y - cy;
    const localX = dx * Math.cos(angle) + dy * Math.sin(angle); const localY = -dx * Math.sin(angle) + dy * Math.cos(angle);
    const near = (a: number, b: number) => Math.abs(a - b) < 14 / zoom;
    const mode = target.id === selectedId && near(localX, 0) && near(localY, -target.height / 2 - 18 / zoom) ? "rotate"
      : target.id === selectedId && near(localX, target.width / 2) && near(localY, target.height / 2) ? "resize" : "move";
    dragRef.current = { id: target.id, x: p.x, y: p.y, left: target.x, top: target.y, width: target.width, height: target.height, rotation: target.rotation, startAngle: Math.atan2(p.y - cy, p.x - cx), mode, box: objectBounds(target), before: objects, others: new Map(selectedIds.length > 1 && selectedIds.includes(target.id) && mode === "move" ? objects.filter((o) => selectedIds.includes(o.id) && o.id !== target.id && !o.locked).map((o) => [o.id, { x: o.x, y: o.y }]) : []) };
  };
  const pointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const raw = point(event);
    const p = tool === "select" || tool === "node" ? raw : snapped(raw);
    if (guideDragRef.current !== null) {
      const gi = guideDragRef.current;
      onGuides(snap.guides.map((g, k) => k === gi ? { ...g, pos: g.axis === "x" ? raw.x : raw.y } : g));
      return;
    }
    if (marqueeRef.current) {
      setMarquee((m) => m ? { ...m, x1: raw.x, y1: raw.y } : m);
      return;
    }
    if (tool === "pen") {
      setHover({ x: p.x, y: p.y });
      const index = penDragRef.current;
      if (index !== null) {
        setPenNodes((nodes) => nodes.map((n, k) => {
          if (k !== index || Math.hypot(p.x - n.p[0], p.y - n.p[1]) < 3 / zoom) return n;
          return { p: n.p, o: [p.x, p.y], i: [2 * n.p[0] - p.x, 2 * n.p[1] - p.y] };
        }));
      }
      return;
    }
    const nd = nodeDragRef.current;
    if (nd) {
      const node = nd.subs[nd.sub].nodes[nd.index];
      if (nd.part === "p") {
        const dx = p.x - node.p[0], dy = p.y - node.p[1];
        node.p = [p.x, p.y]; node.i = [node.i[0] + dx, node.i[1] + dy]; node.o = [node.o[0] + dx, node.o[1] + dy];
      } else {
        const other = nd.part === "o" ? "i" : "o";
        node[nd.part] = [p.x, p.y];
        // Handles stay in line unless Alt is held.
        if (!event.altKey) node[other] = [2 * node.p[0] - p.x, 2 * node.p[1] - p.y];
      }
      if (!nd.moved) { nd.moved = true; onCommit(nd.before); }
      onChange(objects.map((o) => o.id === nd.id ? withSubs(o, nd.subs) : o));
      return;
    }
    if (!dragRef.current && !backgroundDragRef.current && !draft) setCursor(getCursor(event));
    if (draft) setDraft((d) => d ? { ...d, width: p.x - d.x, height: p.y - d.y } : null);
    if (backgroundDragRef.current && tool === "select") onLegacyDragMove(p.x - backgroundDragRef.current.x, p.y - backgroundDragRef.current.y);
    const drag = dragRef.current;
    if (!drag) return;
    let ddx = p.x - drag.x, ddy = p.y - drag.y;
    if (drag.mode === "move" && snap.on) {
      const b = drag.box;
      const r = snapBox({ minX: b.minX + ddx, maxX: b.maxX + ddx, minY: b.minY + ddy, maxY: b.maxY + ddy }, targetsFor([drag.id, ...drag.others.keys()]), snap.grid, 6 / zoom);
      ddx += r.dx; ddy += r.dy;
      setSnapLines(r.lines);
    }
    onChange(objects.map((o) => {
      const other = drag.others.get(o.id);
      if (other) return { ...o, x: other.x + ddx, y: other.y + ddy };
      if (o.id !== drag.id) return o;
      if (drag.mode === "rotate") return { ...o, rotation: drag.rotation + (Math.atan2(p.y - (drag.top + drag.height / 2), p.x - (drag.left + drag.width / 2)) - drag.startAngle) * 180 / Math.PI };
      if (drag.mode === "resize") return { ...o, width: Math.max(8, drag.width + p.x - drag.x), height: Math.max(8, drag.height + p.y - drag.y) };
      return { ...o, x: drag.left + ddx, y: drag.top + ddy };
    }));
  };
  const pointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (guideDragRef.current !== null) {
      const gi = guideDragRef.current;
      const g = snap.guides[gi];
      // Dropped outside the artboard: the guide is removed.
      if (g && (g.pos < 0 || g.pos > (g.axis === "x" ? width : height))) onGuides(snap.guides.filter((_, k) => k !== gi));
      guideDragRef.current = null;
    }
    const m = marqueeRef.current;
    if (m) {
      const end = point(event);
      const inside = objectsInRect(objects, { minX: Math.min(m.x0, end.x), maxX: Math.max(m.x0, end.x), minY: Math.min(m.y0, end.y), maxY: Math.max(m.y0, end.y) });
      // A plain click (no real drag) only clears the selection.
      if (Math.hypot(end.x - m.x0, end.y - m.y0) > 3 / zoom) {
        const ids = expandGroups(objects, inside);
        onSelectIds(m.base.length ? [...m.base.filter((id) => !ids.includes(id)), ...ids] : ids);
      }
      marqueeRef.current = null;
      setMarquee(null);
    }
    setSnapLines([]);
    penDragRef.current = null;
    nodeDragRef.current = null;
    if (draft && tool !== "select") {
      const p = snapped(point(event)); const x = Math.min(draft.x, p.x); const y = Math.min(draft.y, p.y);
      const w = Math.abs(p.x - draft.x) || 1; const h = Math.abs(p.y - draft.y) || 1;
      if (tool !== "pen" && tool !== "node") onCreate(tool, x, y, w, h);
      setDraft(null);
    }
    if (dragRef.current) onCommit(dragRef.current.before);
    dragRef.current = null;
    backgroundDragRef.current = null;
    setCursor(idle);
  };
  return <canvas ref={canvasRef} aria-label="Vector object canvas" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} onPointerLeave={() => { setHover(null); if (!dragRef.current) setCursor(idle); }} className="absolute inset-0 touch-none" style={{ width: width * zoom, height: height * zoom, cursor, pointerEvents: tool !== "select" || objects.length > 0 ? "auto" : "none" }} />;
}
