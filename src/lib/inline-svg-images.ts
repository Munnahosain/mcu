// Illustrator (and several other editors) do not draw an SVG that is embedded as
// <image href="data:image/svg+xml,…">. This swaps every such image for the vector
// content itself, positioned exactly like the image would have been.

let counter = 0;

function decode(href: string): string | null {
  const m = /^data:image\/svg\+xml(;charset=[^;,]+)?(;base64)?,([\s\S]*)$/.exec(href);
  if (!m) return null;
  try {
    return m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
  } catch {
    return null;
  }
}

const unesc = (v: string) => v.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");

export function inlineSvgImages(svg: string): string {
  return svg.replace(/<image\s+([^>]*?)\/?>(?:\s*<\/image>)?/g, (whole, attrStr: string) => {
    const attrs: Record<string, string> = {};
    const order: string[] = [];
    attrStr.replace(/([\w:-]+)\s*=\s*"([^"]*)"/g, (_m, k: string, v: string) => { attrs[k] = v; order.push(k); return ""; });
    const href = unesc(attrs.href ?? attrs["xlink:href"] ?? "");
    const doc = decode(href);
    if (!doc) return whole;
    const root = /<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/i.exec(doc);
    if (!root) return whole;
    const vb = /viewBox="([^"]+)"/i.exec(root[1])?.[1].trim().split(/[\s,]+/).map(Number);
    const vw = parseFloat(/\bwidth="([\d.]+)/i.exec(root[1])?.[1] ?? "");
    const vh = parseFloat(/\bheight="([\d.]+)/i.exec(root[1])?.[1] ?? "");
    const [vx, vy, vW, vH] = vb && vb.length === 4 && vb.every((n) => !isNaN(n)) ? vb : [0, 0, vw || 100, vh || 100];
    const x = parseFloat(attrs.x ?? "0"), y = parseFloat(attrs.y ?? "0");
    const w = parseFloat(attrs.width ?? String(vW)), h = parseFloat(attrs.height ?? String(vH));
    if (!(vW > 0 && vH > 0 && w > 0 && h > 0)) return whole;

    const stretch = /none/.test(attrs.preserveAspectRatio ?? "");
    const sx = stretch ? w / vW : Math.min(w / vW, h / vH);
    const sy = stretch ? h / vH : sx;
    const tx = x + (w - vW * sx) / 2 - vx * sx;
    const ty = y + (h - vH * sy) / 2 - vy * sy;

    // unique ids per instance so several copies of one logo never clash
    const n = ++counter;
    let inner = root[2];
    const ids = [...inner.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    for (const id of ids) {
      const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      inner = inner.replace(new RegExp(`id="${esc}"`, "g"), `id="${id}-i${n}"`).replace(new RegExp(`url\\(#${esc}\\)`, "g"), `url(#${id}-i${n})`).replace(new RegExp(`href="#${esc}"`, "g"), `href="#${id}-i${n}"`);
    }
    const skip = new Set(["href", "xlink:href", "x", "y", "width", "height", "preserveAspectRatio"]);
    const rest = order.filter((k) => !skip.has(k)).map((k) => `${k}="${attrs[k]}"`).join(" ");
    return `<g${rest ? " " + rest : ""}><g transform="translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${sx.toFixed(5)} ${sy.toFixed(5)})">${inner}</g></g>`;
  });
}
