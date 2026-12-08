import type { VectorShape } from '../src/types/studio';

/**
 * Small, dependency-free SVG reader for the Video Studio. It resolves what the old regex pass ignored:
 * inherited group styles, <style> classes, transforms, <use>, gradients, fill-rule and opacity.
 */

interface SvgNode {
  tag: string;
  attrs: Record<string, string>;
  children: SvgNode[];
  text: string;
}

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

interface Paint {
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  fillOpacity: number;
  strokeOpacity: number;
  fillRule: 'nonzero' | 'evenodd';
  color: string;
  matrix: Matrix;
}

export interface ParsedSvg {
  shapes: VectorShape[];
  colors: string[];
  gradients: string[];
  hasText: boolean;
  viewBox: { x: number; y: number; width: number; height: number };
  truncated: boolean;
}

const MAX_SHAPES = 1500;
const NON_RENDERING = new Set([
  'defs', 'clippath', 'mask', 'symbol', 'pattern', 'marker', 'lineargradient', 'radialgradient',
  'filter', 'style', 'title', 'desc', 'metadata', 'script',
]);

const STYLE_PROPS = new Set([
  'fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'fill-rule', 'color', 'transform',
  'display', 'visibility',
]);

function parseAttrs(text: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_.:]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) attrs[m[1].toLowerCase()] = (m[2] ?? m[3] ?? '').trim();
  return attrs;
}

function parseDeclarations(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of css.split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const key = part.slice(0, i).trim().toLowerCase();
    const value = part.slice(i + 1).replace(/!important/i, '').trim();
    if (key && value) out[key] = value;
  }
  return out;
}

function buildTree(svg: string): SvgNode {
  const root: SvgNode = { tag: '#root', attrs: {}, children: [], text: '' };
  const stack: SvgNode[] = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/\s*([a-zA-Z][\w:.-]*)\s*>|<([a-zA-Z][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg)) !== null) {
    const between = svg.slice(last, m.index);
    if (between.trim()) stack[stack.length - 1].text += between;
    last = re.lastIndex;
    if (m[1] !== undefined) {
      stack[stack.length - 1].text += m[1];
    } else if (m[2]) {
      const name = m[2].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === name) {
          stack.length = i;
          break;
        }
      }
    } else if (m[3]) {
      const node: SvgNode = { tag: m[3].toLowerCase().replace(/^svg:/, ''), attrs: parseAttrs(m[4] || ''), children: [], text: '' };
      stack[stack.length - 1].children.push(node);
      if (!m[5]) stack.push(node);
    }
  }
  return root;
}

function walk(node: SvgNode, visit: (n: SvgNode) => void) {
  visit(node);
  for (const child of node.children) walk(child, visit);
}

interface CssRule {
  selector: string;
  specificity: number;
  decl: Record<string, string>;
}

function parseStyleSheets(root: SvgNode): CssRule[] {
  const rules: CssRule[] = [];
  walk(root, (n) => {
    if (n.tag !== 'style') return;
    const css = n.text.replace(/\/\*[\s\S]*?\*\//g, '');
    const re = /([^{}]+)\{([^{}]*)\}/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(css)) !== null) {
      const decl = parseDeclarations(m[2]);
      for (const raw of m[1].split(',')) {
        const selector = raw.trim();
        if (!selector || selector.startsWith('@')) continue;
        const specificity = selector.startsWith('#') ? 3 : selector.startsWith('.') ? 2 : 1;
        rules.push({ selector, specificity, decl });
      }
    }
  });
  return rules.sort((a, b) => a.specificity - b.specificity);
}

function cssFor(node: SvgNode, rules: CssRule[]): Record<string, string> {
  const classes = (node.attrs.class || '').split(/\s+/).filter(Boolean);
  const out: Record<string, string> = {};
  for (const rule of rules) {
    const s = rule.selector;
    const hit =
      s === '*' ||
      s === node.tag ||
      (s.startsWith('.') && classes.includes(s.slice(1))) ||
      (s.startsWith('#') && node.attrs.id === s.slice(1)) ||
      (s.includes('.') && !s.startsWith('.') && s.split('.')[0] === node.tag && classes.includes(s.split('.')[1] ?? ''));
    if (hit) Object.assign(out, rule.decl);
  }
  return out;
}

function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function parseTransform(value: string | undefined): Matrix {
  let m: Matrix = IDENTITY;
  if (!value) return m;
  const re = /(matrix|translate|scale|rotate|skewx|skewy)\s*\(([^)]*)\)/gi;
  let t: RegExpExecArray | null;
  while ((t = re.exec(value)) !== null) {
    const n = t[2].trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (n.some((v) => !Number.isFinite(v))) continue;
    let next: Matrix = IDENTITY;
    switch (t[1].toLowerCase()) {
      case 'matrix': if (n.length === 6) next = n as Matrix; break;
      case 'translate': next = [1, 0, 0, 1, n[0] ?? 0, n[1] ?? 0]; break;
      case 'scale': next = [n[0] ?? 1, 0, 0, n[1] ?? n[0] ?? 1, 0, 0]; break;
      case 'rotate': {
        const a = ((n[0] ?? 0) * Math.PI) / 180;
        const c = Math.cos(a), s = Math.sin(a);
        const rot: Matrix = [c, s, -s, c, 0, 0];
        next = n.length >= 3
          ? multiply(multiply([1, 0, 0, 1, n[1], n[2]], rot), [1, 0, 0, 1, -n[1], -n[2]])
          : rot;
        break;
      }
      case 'skewx': next = [1, 0, Math.tan(((n[0] ?? 0) * Math.PI) / 180), 1, 0, 0]; break;
      case 'skewy': next = [1, Math.tan(((n[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0]; break;
    }
    m = multiply(m, next);
  }
  return m;
}

function applyPoint(m: Matrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/** Absolute points of a path (control points included) and an approximate length. */
function pathGeometry(d: string): { points: Array<[number, number]>; length: number } {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const points: Array<[number, number]> = [];
  let length = 0;
  let cx = 0, cy = 0, sx = 0, sy = 0;
  let i = 0;
  let cmd = '';
  const num = () => Number(tokens[i++]);
  const hasNum = () => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]);
  const push = (x: number, y: number, real: boolean) => {
    points.push([x, y]);
    if (real) {
      length += Math.hypot(x - cx, y - cy);
      cx = x;
      cy = y;
    }
  };
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) cmd = tokens[i++];
    else if (!cmd) break;
    const rel = cmd === cmd.toLowerCase();
    const c = cmd.toUpperCase();
    const ox = rel ? cx : 0;
    const oy = rel ? cy : 0;
    if (c === 'Z') {
      push(sx, sy, true);
      continue;
    }
    if (!hasNum()) continue;
    if (c === 'M') {
      const x = num() + ox, y = num() + oy;
      cx = x; cy = y; sx = x; sy = y;
      points.push([x, y]);
      cmd = rel ? 'l' : 'L';
    } else if (c === 'L') push(num() + ox, num() + oy, true);
    else if (c === 'H') push(num() + ox, cy, true);
    else if (c === 'V') push(cx, num() + oy, true);
    else if (c === 'C') {
      push(num() + ox, num() + oy, false);
      push(num() + ox, num() + oy, false);
      push(num() + ox, num() + oy, true);
    } else if (c === 'S' || c === 'Q') {
      push(num() + ox, num() + oy, false);
      push(num() + ox, num() + oy, true);
    } else if (c === 'T') push(num() + ox, num() + oy, true);
    else if (c === 'A') {
      const rx = Math.abs(num()), ry = Math.abs(num());
      num(); num(); num();
      const x = num() + ox, y = num() + oy;
      // Arcs can bulge past their endpoints; include a padded midpoint so the bbox is not too small.
      const mx = (cx + x) / 2, my = (cy + y) / 2;
      points.push([mx - rx * 0.5, my - ry * 0.5], [mx + rx * 0.5, my + ry * 0.5]);
      push(x, y, true);
    } else i++;
  }
  return { points, length };
}

function resolveColor(value: string | undefined, current: string, gradients: Map<string, string>): string {
  if (!value) return '';
  const v = value.trim();
  if (!v || v === 'inherit') return '';
  if (v === 'none' || v === 'transparent') return 'none';
  if (v === 'currentcolor' || v.toLowerCase() === 'currentcolor') return current;
  const url = v.match(/^url\(\s*['"]?#([^'")\s]+)['"]?\s*\)/i);
  if (url) return gradients.get(url[1]) ?? '#808080';
  return v;
}

function num(value: string | undefined, fallback: number): number {
  const n = parseFloat(value ?? '');
  return Number.isFinite(n) ? n : fallback;
}

function rectPath(x: number, y: number, w: number, h: number, rx: number, ry: number): string {
  if (rx <= 0 && ry <= 0) return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
  rx = Math.min(rx || ry, w / 2);
  ry = Math.min(ry || rx, h / 2);
  return `M ${x + rx} ${y} L ${x + w - rx} ${y} A ${rx} ${ry} 0 0 1 ${x + w} ${y + ry} L ${x + w} ${y + h - ry} A ${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h} L ${x + rx} ${y + h} A ${rx} ${ry} 0 0 1 ${x} ${y + h - ry} L ${x} ${y + ry} A ${rx} ${ry} 0 0 1 ${x + rx} ${y} Z`;
}

function shapeToPath(node: SvgNode): string {
  const a = node.attrs;
  switch (node.tag) {
    case 'path': return a.d || '';
    case 'circle': {
      const cx = num(a.cx, 0), cy = num(a.cy, 0), r = num(a.r, 0);
      return r > 0 ? `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z` : '';
    }
    case 'ellipse': {
      const cx = num(a.cx, 0), cy = num(a.cy, 0), rx = num(a.rx, 0), ry = num(a.ry, 0);
      return rx > 0 && ry > 0 ? `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z` : '';
    }
    case 'rect': {
      const w = num(a.width, 0), h = num(a.height, 0);
      return w > 0 && h > 0 ? rectPath(num(a.x, 0), num(a.y, 0), w, h, num(a.rx, 0), num(a.ry, 0)) : '';
    }
    case 'line': return `M ${num(a.x1, 0)} ${num(a.y1, 0)} L ${num(a.x2, 0)} ${num(a.y2, 0)}`;
    case 'polygon':
    case 'polyline': {
      const n = (a.points || '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
      if (n.length < 4) return '';
      let d = '';
      for (let i = 0; i + 1 < n.length; i += 2) d += `${i === 0 ? 'M' : 'L'} ${n[i]} ${n[i + 1]} `;
      return d + (node.tag === 'polygon' ? 'Z' : '');
    }
    default: return '';
  }
}

export function parseSvgShapes(svgRaw: string): ParsedSvg {
  const tree = buildTree(svgRaw);
  const svgNode = tree.children.find((c) => c.tag === 'svg') ?? tree.children[0];
  if (!svgNode) throw new Error('Invalid SVG file: no <svg> element found.');

  let vb = { x: 0, y: 0, width: 512, height: 512 };
  const vbParts = (svgNode.attrs.viewbox || '').split(/[\s,]+/).map(Number);
  if (vbParts.length === 4 && vbParts.every(Number.isFinite) && vbParts[2] > 0 && vbParts[3] > 0) {
    vb = { x: vbParts[0], y: vbParts[1], width: vbParts[2], height: vbParts[3] };
  } else {
    const w = parseFloat(svgNode.attrs.width || '');
    const h = parseFloat(svgNode.attrs.height || '');
    if (Number.isFinite(w) && w > 0) vb.width = w;
    if (Number.isFinite(h) && h > 0) vb.height = h;
  }

  const rules = parseStyleSheets(tree);
  const byId = new Map<string, SvgNode>();
  const gradients = new Map<string, string>();
  const gradientLabels: string[] = [];
  walk(tree, (n) => {
    if (n.attrs.id) byId.set(n.attrs.id, n);
  });
  walk(tree, (n) => {
    if (n.tag !== 'lineargradient' && n.tag !== 'radialgradient') return;
    let source = n;
    if (!source.children.some((c) => c.tag === 'stop')) {
      const href = (n.attrs['xlink:href'] || n.attrs.href || '').replace('#', '');
      source = byId.get(href) ?? n;
    }
    const stops = source.children
      .filter((c) => c.tag === 'stop')
      .map((s) => ({ ...parseDeclarations(s.attrs.style || ''), ...(s.attrs['stop-color'] ? { 'stop-color': s.attrs['stop-color'] } : {}) })['stop-color'])
      .filter(Boolean) as string[];
    if (stops.length && n.attrs.id) {
      gradients.set(n.attrs.id, stops[Math.floor((stops.length - 1) / 2)]);
      gradientLabels.push(`${n.tag}#${n.attrs.id}(${stops.slice(0, 3).join('->')})`);
    }
  });

  const shapes: VectorShape[] = [];
  const colors = new Set<string>();
  let hasText = false;
  let truncated = false;

  const styleOf = (node: SvgNode, parent: Paint): Paint => {
    const merged: Record<string, string> = {};
    for (const [k, v] of Object.entries(node.attrs)) if (STYLE_PROPS.has(k)) merged[k] = v;
    Object.assign(merged, cssFor(node, rules));
    Object.assign(merged, parseDeclarations(node.attrs.style || ''));
    const color = resolveColor(merged.color, parent.color, gradients) || parent.color;
    return {
      fill: resolveColor(merged.fill, color, gradients) || parent.fill,
      stroke: resolveColor(merged.stroke, color, gradients) || parent.stroke,
      strokeWidth: merged['stroke-width'] ? num(merged['stroke-width'], parent.strokeWidth) : parent.strokeWidth,
      opacity: parent.opacity * Math.max(0, Math.min(1, num(merged.opacity, 1))),
      fillOpacity: merged['fill-opacity'] ? num(merged['fill-opacity'], 1) : parent.fillOpacity,
      strokeOpacity: merged['stroke-opacity'] ? num(merged['stroke-opacity'], 1) : parent.strokeOpacity,
      fillRule: merged['fill-rule'] === 'evenodd' ? 'evenodd' : merged['fill-rule'] === 'nonzero' ? 'nonzero' : parent.fillRule,
      color,
      matrix: multiply(parent.matrix, parseTransform(merged.transform)),
    };
  };

  const hidden = (node: SvgNode) => {
    const style = { ...cssFor(node, rules), ...parseDeclarations(node.attrs.style || '') };
    return node.attrs.display === 'none' || style.display === 'none' || node.attrs.visibility === 'hidden' || style.visibility === 'hidden';
  };

  const render = (node: SvgNode, parent: Paint, depth: number) => {
    if (depth > 24 || NON_RENDERING.has(node.tag) || hidden(node)) return;
    const paint = styleOf(node, parent);

    if (node.tag === 'g' || node.tag === 'svg' || node.tag === 'a' || node.tag === 'switch') {
      for (const child of node.children) {
        if (shapes.length >= MAX_SHAPES) { truncated = true; return; }
        render(child, paint, depth + 1);
      }
      return;
    }
    if (node.tag === 'use') {
      const target = byId.get((node.attrs['xlink:href'] || node.attrs.href || '').replace('#', ''));
      if (!target) return;
      const shifted: Paint = { ...paint, matrix: multiply(paint.matrix, [1, 0, 0, 1, num(node.attrs.x, 0), num(node.attrs.y, 0)]) };
      if (target.tag === 'symbol') for (const child of target.children) render(child, shifted, depth + 1);
      else render({ ...target, attrs: { ...target.attrs } }, shifted, depth + 1);
      return;
    }
    if (node.tag === 'text') {
      const content = (node.text + node.children.map((c) => c.text).join('')).replace(/\s+/g, ' ').trim();
      hasText = true;
      if (!content) return;
      const [x, y] = applyPoint(paint.matrix, num(node.attrs.x, vb.x + vb.width / 2), num(node.attrs.y, vb.y + vb.height / 2));
      const fontSize = num(node.attrs['font-size'], 36);
      const fill = paint.fill && paint.fill !== 'none' ? paint.fill : '#FFFFFF';
      colors.add(fill);
      shapes.push({
        id: node.attrs.id || `text_${shapes.length + 1}`, tag: 'text', d: '', fill, stroke: fill, strokeWidth: 1.5,
        opacity: paint.opacity, approxLength: content.length * fontSize, cx: x, cy: y,
        bbox: { x: x - content.length * fontSize * 0.3, y: y - fontSize, width: content.length * fontSize * 0.6, height: fontSize * 1.2 },
        textContent: content, fontSize,
      });
      return;
    }

    const tag = node.tag as VectorShape['tag'];
    const d = shapeToPath(node);
    if (!d || !['path', 'circle', 'rect', 'ellipse', 'polygon', 'polyline', 'line'].includes(node.tag)) return;
    if (shapes.length >= MAX_SHAPES) { truncated = true; return; }

    const geo = pathGeometry(d);
    if (geo.points.length === 0) return;
    const moved = geo.points.map(([x, y]) => applyPoint(paint.matrix, x, y));
    const xs = moved.map((p) => p[0]);
    const ys = moved.map((p) => p[1]);
    const bbox = {
      x: Math.min(...xs), y: Math.min(...ys),
      width: Math.max(1, Math.max(...xs) - Math.min(...xs)), height: Math.max(1, Math.max(...ys) - Math.min(...ys)),
    };
    const scale = Math.sqrt(Math.abs(paint.matrix[0] * paint.matrix[3] - paint.matrix[1] * paint.matrix[2])) || 1;
    // SVG's default fill is black; the old reader used a bright blue instead.
    const fill = paint.fill === '' ? '#000000' : paint.fill;
    const stroke = paint.stroke === '' ? 'none' : paint.stroke;
    if (fill !== 'none') colors.add(fill);
    if (stroke !== 'none') colors.add(stroke);
    const isMatrix = paint.matrix.some((v, i) => Math.abs(v - IDENTITY[i]) > 1e-9);

    shapes.push({
      id: node.attrs.id || `shape_${shapes.length + 1}`,
      tag, d, fill, stroke,
      strokeWidth: Math.max(0.5, paint.strokeWidth * scale),
      opacity: paint.opacity * (fill !== 'none' ? paint.fillOpacity : paint.strokeOpacity),
      approxLength: Math.max(10, Math.round(geo.length * scale)),
      cx: Number((bbox.x + bbox.width / 2).toFixed(2)),
      cy: Number((bbox.y + bbox.height / 2).toFixed(2)),
      bbox,
      ...(isMatrix ? { transform: `matrix(${paint.matrix.map((v) => Number(v.toFixed(6))).join(' ')})` } : {}),
      ...(paint.fillRule === 'evenodd' ? { fillRule: 'evenodd' as const } : {}),
    });
  };

  const base: Paint = {
    fill: '', stroke: '', strokeWidth: 1, opacity: 1, fillOpacity: 1, strokeOpacity: 1,
    fillRule: 'nonzero', color: '#000000', matrix: IDENTITY,
  };
  render(svgNode, base, 0);

  return {
    shapes,
    colors: Array.from(colors).slice(0, 10),
    gradients: gradientLabels,
    hasText,
    viewBox: vb,
    truncated,
  };
}
