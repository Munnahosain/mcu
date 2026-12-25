"use client";

import Icon, { type IconName, type IconPalette } from "@/components/ui/Icon";

export type SystemCareMapNode = {
  id: string;
  name: string;
  path: string;
  bytes: number;
  reclaimableBytes: number;
  isDirectory: boolean;
};

const palette: Array<{ color: string; ring: string; icon: IconName; tint: IconPalette }> = [
  { color: "#4776ff", ring: "#87a2ff", icon: "cpu", tint: "blue" },
  { color: "#11b98b", ring: "#77ddbd", icon: "folder", tint: "green" },
  { color: "#f28a50", ring: "#ffbd8e", icon: "layers3", tint: "orange" },
  { color: "#9b78ff", ring: "#c8b8ff", icon: "file", tint: "purple" },
  { color: "#28a9c4", ring: "#8ad8e7", icon: "folder-open", tint: "teal" },
  { color: "#df6488", ring: "#f4a6bd", icon: "download", tint: "pink" },
  { color: "#deaf3b", ring: "#efda90", icon: "hard-drive", tint: "yellow" },
  { color: "#5578da", ring: "#a3b4f1", icon: "code", tint: "blue" },
];

const fullSlots = [
  [48, 53], [20, 72], [77, 42], [25, 28], [72, 72], [39, 15], [59, 19], [52, 86], [37, 86], [63, 87], [87, 18], [12, 22],
] as const;
const compactSlots = [[48, 51], [20, 69], [78, 38], [25, 24], [72, 75], [42, 14], [60, 18], [52, 86]] as const;
const formatBytes = (bytes: number) => {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / (1024 ** unit)).toFixed(unit ? 1 : 0)} ${units[unit]}`;
};

export default function SystemCareBubbleMap({ nodes, selectedId, onSelect, compact = false }: { nodes: SystemCareMapNode[]; selectedId?: string | null; onSelect?: (id: string) => void; compact?: boolean }) {
  const slots = compact ? compactSlots : fullSlots;
  const visible = nodes.slice(0, slots.length);
  const maxBytes = Math.max(1, ...visible.map((node) => node.bytes));
  if (!visible.length) return <div className={`grid ${compact ? "min-h-[210px]" : "min-h-[430px]"} place-items-center rounded-2xl border border-dashed border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] p-6 text-center`}><div><Icon name="folder-open" palette="teal" className="mx-auto h-8 w-8" /><p className="mt-3 text-sm font-semibold text-[var(--s-on-surface)]">No folder sizes to map yet</p><p className="mt-1 max-w-xs text-xs text-[var(--s-on-surface-variant)]">Choose a folder to measure its real contents.</p></div></div>;

  return <div className={`relative isolate w-full overflow-hidden rounded-2xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] ${compact ? "min-h-[230px]" : "min-h-[430px]"}`} aria-label="Folder space bubble map">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: "radial-gradient(var(--s-outline-variant) 1px,transparent 1px)", backgroundSize: "20px 20px" }} />
    {visible.map((node, index) => {
      const [x, y] = slots[index];
      const itemStyle = palette[index % palette.length];
      const proportional = Math.sqrt(node.bytes / maxBytes);
      const diameter = compact ? Math.round(48 + 65 * proportional) : Math.round(54 + 146 * proportional);
      const selected = node.id === selectedId;
      return <button key={node.id} type="button" onClick={() => onSelect?.(node.id)} aria-pressed={selected} aria-label={`${node.name}, ${formatBytes(node.bytes)}${node.reclaimableBytes ? `, ${formatBytes(node.reclaimableBytes)} reclaimable` : ""}`} className={`absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center overflow-visible rounded-full px-2 text-center transition duration-200 hover:z-20 hover:scale-[1.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${selected ? "ring-2 ring-[var(--primary)] ring-offset-2 ring-offset-[var(--s-surface-lowest)]" : ""}`} style={{ left: `${x}%`, top: `${y}%`, width: diameter, height: diameter, background: `radial-gradient(circle at 32% 26%, color-mix(in srgb,${itemStyle.color} 18%,var(--s-surface-high)), var(--s-surface-lowest) 76%)`, border: `1.5px solid ${itemStyle.ring}`, boxShadow: selected ? `0 12px 28px color-mix(in srgb,${itemStyle.color} 24%,transparent)` : `0 8px 20px color-mix(in srgb,${itemStyle.color} 14%,transparent)` }}>
        {node.reclaimableBytes > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-gradient-to-r from-orange-400 to-rose-500 px-1.5 py-0.5 font-mono text-[8px] font-bold leading-none text-white shadow">−{formatBytes(node.reclaimableBytes).replace(" ", "")}</span>}
        {diameter > (compact ? 77 : 78) && <span className="mb-1 grid h-6 w-6 place-items-center rounded-full" style={{ background: `linear-gradient(135deg,${itemStyle.color},${itemStyle.ring})` }}><Icon name={node.isDirectory ? itemStyle.icon : "file"} palette={itemStyle.tint} className="h-3.5 w-3.5" /></span>}
        <span className={`max-w-full truncate font-semibold leading-tight text-[var(--s-on-surface)] ${diameter > 130 ? "text-[11px]" : "text-[9px]"}`}>{node.name}</span>
        <span className="mt-0.5 font-mono text-[8px] tabular-nums text-[var(--s-on-surface-variant)]">{formatBytes(node.bytes)}</span>
      </button>;
    })}
  </div>;
}
