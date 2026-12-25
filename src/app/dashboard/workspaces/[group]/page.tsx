import Link from "next/link";
import { notFound } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { DASHBOARD_NAVIGATION, findDashboardGroup, type DashboardFeature } from "@/lib/dashboard-navigation";
import { StudioHud, StudioTopbarBadge } from "@/components/studio/StudioSlots";

export function generateStaticParams() {
  return DASHBOARD_NAVIGATION.flatMap((item) => item.type === "group" ? [{ group: item.id }] : []);
}

function MotionPreview() {
  return <div className="relative h-full w-full overflow-hidden rounded-lg border border-[var(--s-outline-variant)] bg-[#111820] p-3">
    <div className="flex h-[55%] items-center gap-1.5 border-b border-white/10 pb-2">
      {[0, 1, 2, 3].map((frame) => <div key={frame} className="relative h-full flex-1 overflow-hidden rounded-[5px] border border-white/10 bg-[#1d2930]">
        <span className="absolute bottom-1 left-1 h-[30%] w-[65%] rounded-t-full bg-[color-mix(in_srgb,var(--c-pink)_78%,white)]" style={{ transform: `translateX(${frame * 2}px) scaleY(${0.7 + frame * 0.08})`, transformOrigin: "bottom" }} />
      </div>)}
    </div>
    <div className="space-y-1.5 pt-2">
      {["52%", "73%", "36%"].map((width, index) => <div key={width} className="h-1.5 rounded-full bg-white/10"><div className="h-full rounded-full bg-[var(--c-pink)]" style={{ width, opacity: 1 - index * 0.14 }} /></div>)}
    </div>
  </div>;
}

function ShaderPreview() {
  return <div className="relative h-full w-full overflow-hidden rounded-lg border border-[var(--s-outline-variant)] bg-[#10151a]">
    <svg viewBox="0 0 280 150" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs><radialGradient id="shader-core"><stop stopColor="#a5f3fc" /><stop offset=".28" stopColor="#16c784" /><stop offset=".66" stopColor="#3478d4" /><stop offset="1" stopColor="#10151a" /></radialGradient></defs>
      <ellipse cx="140" cy="76" rx="88" ry="48" fill="url(#shader-core)" opacity=".86" />
      {Array.from({ length: 8 }, (_, index) => <ellipse key={index} cx="140" cy="76" rx={48 + index * 5} ry={20 + index * 3} fill="none" stroke={index % 2 ? "#87f5d1" : "#c8f7ff"} strokeOpacity={0.6 - index * 0.045} strokeWidth="1.2" transform={`rotate(${index * 13} 140 76)`} />)}
    </svg>
  </div>;
}

function KineticPreview() {
  return <div className="relative flex h-full items-center justify-center overflow-hidden rounded-lg border border-[var(--s-outline-variant)] bg-[#111820]">
    <div className="absolute inset-x-5 bottom-4 h-px bg-white/15" />
    <div className="absolute inset-x-8 bottom-2 flex justify-between text-[8px] font-mono text-white/45"><span>00:00</span><span>00:02</span><span>00:04</span></div>
    <svg viewBox="0 0 280 150" className="h-full w-full" aria-hidden="true">
      <defs><linearGradient id="kinetic-trail"><stop stopColor="#16c784" stopOpacity="0" /><stop offset="1" stopColor="#16c784" /></linearGradient><radialGradient id="kinetic-glow"><stop stopColor="#16c784" stopOpacity=".45" /><stop offset="1" stopColor="#16c784" stopOpacity="0" /></radialGradient></defs>
      <ellipse cx="140" cy="72" rx="98" ry="45" fill="url(#kinetic-glow)" />
      {[0, 1, 2, 3].map((i) => <path key={i} d={`M${45 + i * 7} ${91 - i * 8} C100 25, 172 125, ${228 - i * 5} ${50 + i * 9}`} fill="none" stroke={i % 2 ? "#a78bfa" : "url(#kinetic-trail)"} strokeOpacity={.75 - i * .1} strokeWidth={i === 0 ? 2.5 : 1.2} />)}
      <circle cx="190" cy="66" r="7" fill="#f0abfc" /><circle cx="190" cy="66" r="15" fill="none" stroke="#f0abfc" strokeOpacity=".45" />
    </svg>
  </div>;
}

function CleanupPreview({ kind }: { kind: "cleanup-temp" | "cleanup-browser" | "cleanup-app" }) {
  if (kind === "cleanup-browser") return <div className="flex h-full items-center justify-center gap-2 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><Icon name="globe" palette="blue" className="h-8 w-8" /><div className="space-y-1.5">{[80, 56, 68].map((width) => <div key={width} className="h-1.5 rounded-full bg-[var(--s-outline-variant)]" style={{ width }} />)}</div></div>;
  if (kind === "cleanup-app") return <div className="flex h-full items-center justify-center gap-2 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]">{["box", "layers3", "image"].map((name, index) => <div key={name} className="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)]" style={{ transform: `translateY(${index === 1 ? -7 : 3}px)` }}><Icon name={name as DashboardFeature["icon"]} palette={index === 0 ? "purple" : index === 1 ? "teal" : "orange"} className="h-5 w-5" /></div>)}</div>;
  return <div className="flex h-full items-center justify-center rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><div className="grid grid-cols-4 gap-1">{Array.from({ length: 16 }, (_, index) => <span key={index} className={`h-3 w-3 rounded-[3px] ${index % 5 === 0 ? "bg-[var(--primary)]" : "bg-[var(--s-outline-variant)]"}`} />)}</div></div>;
}

function CarePreview({ kind, feature }: { kind: "storage" | "large" | "duplicates" | "startup" | "security" | "maintenance" | "system-status" | "smart-scan" | "downloads" | "applications" | "history"; feature: DashboardFeature }) {
  if (kind === "storage") return <div className="flex h-full items-end justify-center gap-2 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-8 pb-7">{[48, 76, 58, 90, 66].map((height, index) => <div key={index} className="w-7 rounded-t-md border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)]" style={{ height }}><div className="mt-auto h-1/2 rounded-t-sm bg-[color-mix(in_srgb,var(--primary)_55%,transparent)]" /></div>)}</div>;
  if (kind === "duplicates") return <div className="flex h-full items-center justify-center gap-3 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><Icon name="file" palette="blue" className="h-10 w-10" /><Icon name="copy" palette="pink" className="h-10 w-10" /></div>;
  if (kind === "smart-scan") return <div className="flex h-full items-center justify-center rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><div className="space-y-2">{["Temp files", "Browser cache", "App cache"].map((label) => <div key={label} className="flex items-center gap-2 rounded-md border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] px-3 py-2"><span className="h-2 w-2 rounded-full bg-[var(--primary)]" /><span className="text-[10px] text-[var(--s-on-surface-variant)]">{label}</span></div>)}</div></div>;
  if (kind === "downloads") return <div className="flex h-full items-center justify-center gap-4 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><Icon name="download" palette="blue" className="h-10 w-10" /><div className="rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] px-3 py-2 text-xs text-[var(--s-on-surface-variant)]">90+ days</div></div>;
  if (kind === "large") return <div className="flex h-full flex-col justify-center gap-2 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-5">{[{ name: "Render_final.mov", size: "1.8 GB", width: "88%" }, { name: "Archive.zip", size: "640 MB", width: "46%" }, { name: "Capture.raw", size: "312 MB", width: "24%" }].map((file) => <div key={file.name} className="rounded-md border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] px-2.5 py-1.5"><div className="flex justify-between gap-2 text-[9px]"><span className="truncate text-[var(--s-on-surface)]">{file.name}</span><span className="shrink-0 text-[var(--s-on-surface-variant)]">{file.size}</span></div><div className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--s-surface-container)]"><div className="h-full rounded-full bg-[var(--primary)]" style={{ width: file.width }} /></div></div>)}</div>;
  if (kind === "security" || kind === "system-status") return <div className="flex h-full items-center gap-4 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-5"><div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-[5px] border-[var(--primary)]/70 bg-[var(--s-surface-low)]"><Icon name={kind === "security" ? "shield-check" : "gauge"} palette="green" className="h-7 w-7" /></div><div className="min-w-0 flex-1 space-y-2">{["Protection", "Firewall", "Updates"].map((label, index) => <div key={label} className="flex items-center justify-between gap-2 rounded-md bg-[var(--s-surface-low)] px-2 py-1"><span className="text-[9px] text-[var(--s-on-surface-variant)]">{label}</span><span className={`rounded-full px-1.5 text-[8px] ${index === 2 ? "bg-[var(--s-surface-container)] text-[var(--s-on-surface-variant)]" : "bg-[color-mix(in_srgb,var(--primary)_18%,transparent)] text-[var(--primary)]"}`}>{index === 2 ? "Checked" : "On"}</span></div>)}</div></div>;
  if (kind === "maintenance") return <div className="flex h-full items-center justify-center gap-3 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]">{[{ icon: "refresh-cw", label: "DNS" }, { icon: "trash2", label: "Bin" }].map((action) => <div key={action.label} className="flex w-24 flex-col items-center gap-2 rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] p-3"><Icon name={action.icon as DashboardFeature["icon"]} palette={action.label === "DNS" ? "teal" : "orange"} className="h-6 w-6" /><span className="text-[9px] text-[var(--s-on-surface-variant)]">{action.label}</span></div>)}</div>;
  if (kind === "applications") return <div className="flex h-full flex-col justify-center gap-2 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-7">{[0, 1, 2].map((row) => <div key={row} className="flex items-center gap-2 rounded-md border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] p-2"><span className="h-5 w-5 rounded bg-[var(--s-surface-container)]" /><span className="h-2 w-20 rounded bg-[var(--s-outline-variant)]" /></div>)}</div>;
  if (kind === "history") return <div className="flex h-full flex-col justify-center gap-2 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-8">{[78, 54, 66].map((width, index) => <div key={index} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[var(--primary)]" /><span className="h-1.5 rounded-full bg-[var(--s-outline-variant)]" style={{ width }} /></div>)}</div>;
  if (kind === "startup") return <div className="flex h-full flex-col justify-center gap-2 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-8">{[0, 1, 2].map((item) => <div key={item} className="flex items-center justify-between rounded-md border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] px-2 py-1"><span className="h-2 w-16 rounded bg-[var(--s-outline-variant)]" /><span className={`h-4 w-7 rounded-full ${item === 1 ? "bg-[var(--s-outline-variant)]" : "bg-[var(--primary)]"}`} /></div>)}</div>;
  return <div className="flex h-full items-center justify-center rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)]"><Icon name={feature.icon} palette={feature.color} className="h-8 w-8" /></div></div>;
}

function DesignPreview({ feature }: { feature: DashboardFeature }) {
  if (feature.href.endsWith("/typebox")) return <div className="flex h-full items-center justify-center rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><span className="font-[family-name:var(--font-space-grotesk)] text-6xl font-semibold tracking-[-0.09em] text-[var(--s-on-surface)]">Aa</span></div>;
  if (feature.href.endsWith("/palette")) return <div className="flex h-full items-center justify-center gap-2 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]">{["#16c784", "#4a8fe7", "#ffb84d", "#f06a91"].map((color) => <span key={color} className="h-16 w-8 rounded-md border border-black/10" style={{ backgroundColor: color }} />)}</div>;
  if (feature.href.endsWith("/grid-generator")) return <div className="flex h-full items-center justify-center rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><div className="grid grid-cols-5 gap-1">{Array.from({ length: 25 }, (_, i) => <span key={i} className={`h-5 w-5 rounded-[3px] border ${i === 6 || i === 7 || i === 11 || i === 12 ? "border-[var(--primary)] bg-[color-mix(in_srgb,var(--primary)_24%,transparent)]" : "border-[var(--s-outline-variant)]"}`} />)}</div></div>;
  if (feature.href.endsWith("/bento")) return <div className="grid h-full grid-cols-4 grid-rows-3 gap-2 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] p-5"><span className="col-span-2 row-span-2 rounded-md bg-[color-mix(in_srgb,var(--primary)_28%,var(--s-surface-low))]" /><span className="col-span-2 rounded-md bg-[var(--s-surface-low)]" /><span className="rounded-md bg-[var(--s-surface-low)]" /><span className="rounded-md bg-[var(--s-surface-low)]" /><span className="col-span-2 rounded-md bg-[color-mix(in_srgb,var(--primary)_15%,var(--s-surface-low))]" /></div>;
  if (feature.href.endsWith("/knit-studio")) return <div className="flex h-full items-center justify-center overflow-hidden rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><svg viewBox="0 0 180 100" className="h-28 w-48" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${12 + i * 20},10 C${i % 2 ? 50 : -20},40 ${i % 2 ? -20 : 50},60 ${12 + i * 20},90`} fill="none" stroke="var(--primary)" strokeOpacity={0.9 - i * 0.07} strokeWidth="4" strokeLinecap="round" />)}</svg></div>;
  if (feature.href.endsWith("/ascii")) return <div className="flex h-full items-center justify-center rounded-lg border border-[var(--s-outline-variant)] bg-[#151b20] font-mono text-[11px] leading-[1.25] text-[#72e8be]"><pre aria-hidden="true">{` .:-=+*#%@\n :-=+*#%@\n:-=+*#%@ `}</pre></div>;
  if (feature.href.endsWith("/3d-icon-studio")) return <div className="flex h-full items-center justify-center overflow-hidden rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><svg viewBox="0 0 180 120" className="h-28 w-40" aria-hidden="true"><path d="M90 20 135 44 90 68 45 44Z" fill="#75e2bb" stroke="#111820" strokeWidth="3"/><path d="M45 44 90 68V105L45 80Z" fill="#258c72" stroke="#111820" strokeWidth="3"/><path d="M90 68 135 44V80L90 105Z" fill="#3db99a" stroke="#111820" strokeWidth="3"/><path d="M90 20V56M45 44l45 24 45-24" fill="none" stroke="white" strokeOpacity=".45" strokeWidth="2"/></svg></div>;
  if (feature.href.endsWith("/bg-remover")) return <div className="relative flex h-full items-center justify-center overflow-hidden rounded-lg border border-[var(--s-outline-variant)]" style={{ backgroundImage: "linear-gradient(45deg,#c5cbd0 25%,transparent 25%),linear-gradient(-45deg,#c5cbd0 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#c5cbd0 75%),linear-gradient(-45deg,transparent 75%,#c5cbd0 75%)", backgroundSize: "20px 20px", backgroundPosition: "0 0,0 10px,10px -10px,-10px 0" }}><div className="relative h-20 w-14 rounded-t-[50%] border-2 border-[#4a8fe7] bg-[var(--s-surface-low)]"><span className="absolute -top-5 left-3 h-8 w-8 rounded-full border-2 border-[#4a8fe7] bg-[var(--s-surface-low)]" /></div></div>;
  if (feature.href.endsWith("/aura-forge")) return <div className="flex h-full items-center justify-center rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><svg viewBox="0 0 200 120" className="h-28 w-48" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M10 ${28 + i * 14} C55 ${10 + i * 9}, 130 ${100 - i * 8}, 190 ${22 + i * 14}`} fill="none" stroke={i % 2 ? "#16c784" : "#4a8fe7"} strokeOpacity=".75" strokeWidth="2" />)}</svg></div>;
  return <div className="flex h-full items-center justify-center rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><Icon name={feature.icon} palette={feature.color} className="h-10 w-10" /></div>;
}

function FeaturePreview({ feature, groupId }: { feature: DashboardFeature; groupId: string }) {
  if (feature.preview === "motion") return <MotionPreview />;
  if (feature.preview === "shader") return <ShaderPreview />;
  if (feature.href.endsWith("/kinetic-fx")) return <KineticPreview />;
  if (feature.preview === "cleanup-browser" || feature.preview === "cleanup-app") return <CleanupPreview kind={feature.preview} />;
  if (feature.preview === "cleanup-temp") return <CleanupPreview kind="cleanup-temp" />;
  if (groupId === "care" && feature.preview && ["storage", "large", "duplicates", "startup", "security", "maintenance", "system-status", "smart-scan", "downloads", "applications", "history"].includes(feature.preview)) return <CarePreview kind={feature.preview as "storage" | "large" | "duplicates" | "startup" | "security" | "maintenance" | "system-status" | "smart-scan" | "downloads" | "applications" | "history"} feature={feature} />;
  if (groupId === "design") return <DesignPreview feature={feature} />;
  return <div className={`relative flex h-full items-center justify-center overflow-hidden rounded-lg border border-[var(--s-outline-variant)] ${groupId === "design" ? "bg-[var(--s-surface-container)]" : "bg-[var(--s-surface-low)]"}`}>
    <div aria-hidden="true" className="absolute inset-0 opacity-45" style={{ backgroundImage: "radial-gradient(circle, color-mix(in srgb, var(--primary) 25%, transparent) 1px, transparent 1px)", backgroundSize: "16px 16px" }} />
    <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] shadow-sm">
      <Icon name={feature.icon} palette={feature.color} className="h-8 w-8" />
    </div>
  </div>;
}

export default async function DashboardWorkspaceOverview({ params }: { params: Promise<{ group: string }> }) {
  const { group: groupId } = await params;
  const group = findDashboardGroup(groupId);
  if (!group) notFound();

  return <div className="flex min-h-[calc(100dvh-var(--studio-chrome-top))] w-full flex-col bg-[var(--s-surface-lowest)]">
    <StudioTopbarBadge><span className="studio-chip">{group.children.length} tools</span></StudioTopbarBadge>
    <StudioHud left={<span className="studio-hud-label">{group.name}</span>} showInspectorToggle={false} />
    <section aria-label={`${group.name} tools`} className="mx-auto grid w-full max-w-[1280px] grid-cols-1 content-start gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {group.children.map((feature) => <Link key={feature.href} href={feature.href} className="studio-panel group flex min-h-[224px] flex-col overflow-hidden p-2.5 transition duration-150 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--primary)_55%,var(--s-outline-variant))] hover:bg-[var(--s-surface-container)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
        <div className="h-36 w-full shrink-0 sm:h-40"><FeaturePreview feature={feature} groupId={group.id} /></div>
        <div className="flex items-center justify-between px-1 pb-1 pt-2.5">
          <span className="text-[13px] font-semibold text-[var(--s-on-surface)]">{feature.name}</span>
          <Icon name={feature.icon} palette={feature.color} className="h-4 w-4 opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100" />
        </div>
      </Link>)}
    </section>
  </div>;
}
