import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { DASHBOARD_NAVIGATION, findDashboardGroup, type DashboardFeature } from "@/lib/dashboard-navigation";
import { StudioHud, StudioTopbarBadge } from "@/components/studio/StudioSlots";

export function generateStaticParams() {
  return DASHBOARD_NAVIGATION.flatMap((item) => item.type === "group" ? [{ group: item.id }] : []);
}

function MotionPreview() {
  return <div className="relative h-full overflow-hidden rounded-lg border border-[var(--s-outline-variant)] bg-[#111820] p-2.5 text-white">
    <style>{"@keyframes workspace-preview-loop{0%,100%{transform:translate(0,0) rotate(-8deg)}50%{transform:translate(16px,-4px) rotate(8deg)}}.motion-preview-orbit{animation:workspace-preview-loop 3.2s ease-in-out infinite}@media(prefers-reduced-motion:reduce){.motion-preview-orbit{animation:none}}"}</style>
    <div className="flex justify-between border-b border-white/10 pb-1 text-[7px] text-white/55"><span>SCENE_01 · 1920 × 1080</span><span className="text-[#f06a91]">● LOOP</span></div>
    <div className="relative mt-2 h-[53%] overflow-hidden rounded border border-white/10 bg-[#19252d]"><div className="absolute inset-0 opacity-30" style={{ backgroundImage: "linear-gradient(90deg,transparent 49.5%,#ffffff25 50%,transparent 50.5%),linear-gradient(transparent 49.5%,#ffffff25 50%,transparent 50.5%)", backgroundSize: "24px 24px" }} /><div className="absolute inset-0 flex items-center justify-center"><div className="motion-preview-orbit relative h-14 w-20"><span className="absolute left-2 top-2 h-8 w-8 rounded-lg border border-[#ff8db0] bg-[#f06a91]/30" /><span className="absolute right-2 top-5 h-5 w-5 rounded-full border border-[#a78bfa] bg-[#a78bfa]/30" /></div></div><span className="absolute bottom-1 left-2 text-[7px]">PREVIEW · 00:02</span><span className="absolute right-2 top-2 text-[9px]">▶</span></div>
    <div className="mt-2 space-y-1"><div className="h-1.5 w-full rounded bg-[#f06a91]/75" /><div className="h-1.5 w-[72%] rounded bg-[#4a8fe7]/70" /><div className="h-1.5 w-[48%] rounded bg-[#16c784]/65" /></div>
  </div>;
}

function ShaderPreview() {
  return <div className="relative h-full overflow-hidden rounded-lg border border-[var(--s-outline-variant)] bg-[#10151a]">
    <svg viewBox="0 0 280 150" className="h-full w-full" aria-hidden="true"><defs><radialGradient id="shader-core"><stop stopColor="#a5f3fc"/><stop offset=".3" stopColor="#16c784"/><stop offset=".7" stopColor="#3478d4"/><stop offset="1" stopColor="#10151a"/></radialGradient></defs><ellipse cx="140" cy="76" rx="88" ry="48" fill="url(#shader-core)" />{Array.from({length:8},(_,i)=><ellipse key={i} cx="140" cy="76" rx={48+i*5} ry={20+i*3} fill="none" stroke="#c8f7ff" strokeOpacity=".4" transform={`rotate(${i*13} 140 76)`}/>)}</svg>
    <span className="absolute left-2 top-2 rounded bg-black/35 px-1.5 py-1 text-[7px] text-white/70">WEBGL · LIVE OUTPUT</span>
  </div>;
}

function KineticPreview() {
  return <div className="relative flex h-full items-center justify-center overflow-hidden rounded-lg border border-[var(--s-outline-variant)] bg-[#111820]"><svg viewBox="0 0 280 150" className="h-full w-full" aria-hidden="true"><path d="M35 100Q120 10 245 65M35 108Q120 18 245 73M35 116Q120 26 245 81" fill="none" stroke="#f0abfc" strokeOpacity=".75" strokeWidth="2"/><circle cx="190" cy="66" r="9" fill="#16c784"/><circle cx="190" cy="66" r="18" fill="none" stroke="#16c784" strokeOpacity=".4"/></svg><div className="absolute inset-x-5 bottom-2 flex justify-between text-[7px] text-white/45"><span>00:00</span><span>FX PREVIEW</span><span>00:04</span></div></div>;
}

function DataPreview() {
  return <div className="grid h-full grid-cols-[1.2fr_.8fr] gap-2 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] p-2"><div className="relative overflow-hidden rounded border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)]"><svg viewBox="0 0 180 110" className="h-full w-full" aria-hidden="true"><path d="M-5 20 30 10 54 27 81 12 107 26 135 11 185 26M-10 53 24 42 45 57 70 40 94 58 122 43 150 62 190 44M-5 87 28 72 50 91 76 71 105 89 132 73 158 92 190 77M35-5 43 30 30 57 44 83 33 115M88-5 80 22 96 50 84 75 98 115M141-5 130 26 148 49 135 78 150 115" fill="none" stroke="var(--s-outline-variant)" strokeWidth="2"/><path d="M18 82 46 67 68 76 97 43 118 49 153 23" fill="none" stroke="var(--primary)" strokeWidth="3"/><circle cx="97" cy="43" r="4" fill="var(--primary)"/></svg><span className="absolute left-1 top-1 rounded bg-[var(--s-surface-low)] px-1 text-[7px]">MAP</span></div><div className="flex flex-col justify-between rounded border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] p-2"><span className="text-[7px] text-[var(--s-on-surface-variant)]">DATA SERIES</span><svg viewBox="0 0 100 65" className="w-full" aria-hidden="true"><path d="M3 56 20 43 34 47 48 22 63 31 78 12 97 18" fill="none" stroke="var(--primary)" strokeWidth="3"/></svg><div className="h-1 rounded bg-[var(--primary)]/60"/></div></div>;
}

function DesignPreview({ feature }: { feature: DashboardFeature }) {
  const shell = "relative flex h-full items-center justify-center overflow-hidden rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]";
  if (feature.href.endsWith("/3d-icon-studio")) return <div className={`${shell} flex-col`}><span className="absolute left-2 top-2 text-[7px] text-[var(--s-on-surface-variant)]">SVG → 3D MODEL</span><svg viewBox="0 0 180 120" className="h-24 w-36" aria-hidden="true"><path d="M90 20 135 44 90 68 45 44Z" fill="var(--s-surface-low)" stroke="var(--s-on-surface-variant)" strokeWidth="2.5"/><path d="M45 44 90 68V105L45 80Z" fill="var(--s-surface-container)" stroke="var(--s-on-surface-variant)" strokeWidth="2.5"/><path d="M90 68 135 44V80L90 105Z" fill="var(--s-outline-variant)" stroke="var(--s-on-surface-variant)" strokeWidth="2.5"/></svg><span className="absolute bottom-2 text-[7px] text-[var(--s-on-surface-variant)]">EXTRUDE · BEVEL · LIGHT</span></div>;
  if (feature.href.endsWith("/bg-remover")) return <div className={`${shell} checkerboard-pattern`}><svg viewBox="0 0 80 100" className="h-24 w-20" aria-hidden="true"><path d="M24 25 31 16h18l7 9 12 7-7 18v35H19V50l-7-18Z" fill="var(--s-surface-low)" stroke="var(--primary)" strokeWidth="2"/><path d="m19 50 21 6 28-6" fill="none" stroke="var(--primary)" strokeWidth="2"/></svg><span className="absolute bottom-2 rounded bg-[var(--s-surface-low)] px-2 py-1 text-[7px]">TRANSPARENT PNG</span></div>;
  if (feature.href.endsWith("/grid-generator")) return <div className={`${shell} flex-col`}><span className="absolute left-2 top-2 text-[7px] text-[var(--s-on-surface-variant)]">GRID BUILDER · 4 × 3</span><div className="grid h-[68%] w-[78%] grid-cols-4 grid-rows-3 gap-1">{Array.from({length:12},(_,i)=><span key={i} className={`rounded border ${[0,5,10].includes(i)?"border-[var(--primary)] bg-[var(--primary)]/20":"border-[var(--s-outline-variant)] bg-[var(--s-surface-low)]"}`}/>)}</div></div>;
  if (feature.href.endsWith("/bento")) return <div className="grid h-full grid-cols-4 grid-rows-3 gap-1.5 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] p-3"><span className="col-span-2 row-span-2 rounded bg-[var(--primary)]/25"/><span className="col-span-2 rounded bg-[var(--s-surface-low)]"/><span className="rounded bg-[var(--s-surface-low)]"/><span className="rounded bg-[var(--s-surface-low)]"/><span className="col-span-2 rounded bg-[var(--primary)]/15"/></div>;
  if (feature.href.endsWith("/palette")) return <div className={`${shell} gap-2`}>{["#16c784","#4a8fe7","#ffb84d","#f06a91"].map(color=><span key={color} className="h-16 w-8 rounded border border-black/10" style={{backgroundColor:color}}/>)}</div>;
  if (feature.href.endsWith("/knit-studio")) return <div className={`${shell} flex-col`}><span className="absolute left-2 top-2 text-[7px] text-[var(--s-on-surface-variant)]">STITCH CHART · SVG</span><div className="grid grid-cols-8 gap-1">{Array.from({length:40},(_,i)=><span key={i} className={`h-3 w-3 rounded-full border border-[var(--primary)] ${i%2?"bg-[var(--primary)]/25":""}`}/>)}</div></div>;
  if (feature.href.endsWith("/typebox")) return <div className={`${shell} flex-col`}><span className="absolute left-2 top-2 text-[7px] text-[var(--s-on-surface-variant)]">TYPEBOX · LIVE TYPE</span><span className="font-[family-name:var(--font-space-grotesk)] text-6xl font-semibold tracking-[-0.09em]">Aa</span><div className="absolute bottom-3 h-1 w-2/3 rounded bg-[var(--primary)]/50"/></div>;
  if (feature.href.endsWith("/ascii")) return <div className={`${shell} bg-[#151b20] font-mono text-[11px] leading-[1.25] text-[#72e8be]`}><pre aria-hidden="true">{` .:-=+*#%@\n :-=+*#%@\n:-=+*#%@ `}</pre></div>;
  if (feature.href.endsWith("/pressmark")) return <div className={`${shell} gap-3`}>{["rotate-[-8deg]", "rotate-[6deg]"].map((tilt) => <span key={tilt} className={`flex h-16 w-16 items-center justify-center rounded-full border-4 border-[var(--s-on-surface)] bg-[var(--primary)]/80 ${tilt}`}><span className="h-9 w-9 rounded-full border border-dashed border-white/80" /></span>)}</div>;
  if (feature.href.endsWith("/aura-forge")) return <div className={shell}><svg viewBox="0 0 200 120" className="h-full w-full" aria-hidden="true">{[0,1,2,3,4].map(i=><path key={i} d={`M10 ${28+i*14} C55 ${10+i*9},130 ${100-i*8},190 ${22+i*14}`} fill="none" stroke={i%2?"#16c784":"#4a8fe7"} strokeWidth="3" strokeOpacity=".8"/>)}</svg></div>;
  return <div className={shell}><Icon name={feature.icon} palette={feature.color} className="h-10 w-10"/></div>;
}

function FeaturePreview({ feature, groupId }: { feature: DashboardFeature; groupId: string }) {
  if (feature.preview === "data") return <DataPreview/>;
  if (feature.preview === "motion") return <MotionPreview/>;
  if (feature.preview === "shader") return <ShaderPreview/>;
  if (feature.href.endsWith("/kinetic-fx")) return <KineticPreview/>;
  if (groupId === "design") return <DesignPreview feature={feature}/>;
  return <div className="flex h-full items-center justify-center rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)]"><Icon name={feature.icon} palette={feature.color} className="h-9 w-9"/></div>;
}

export default async function DashboardWorkspaceOverview({ params }: { params: Promise<{ group: string }> }) {
  const { group: groupId } = await params;
  if (groupId === "care") redirect("/dashboard/cleanup");
  const group = findDashboardGroup(groupId);
  if (!group) notFound();
  return <div className="flex min-h-[calc(100dvh-var(--studio-chrome-top))] w-full flex-col bg-[var(--s-surface-lowest)]"><StudioTopbarBadge><span className="studio-chip">{group.children.length} tools</span></StudioTopbarBadge><StudioHud left={<span className="studio-hud-label">{group.name}</span>} showInspectorToggle={false}/><section aria-label={`${group.name} tools`} className="mx-auto grid w-full max-w-[1280px] grid-cols-1 content-start gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{group.children.map(feature=><Link key={feature.href} href={feature.href} className="studio-panel group flex min-h-[224px] flex-col overflow-hidden p-2.5 transition duration-150 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--primary)_55%,var(--s-outline-variant))] hover:bg-[var(--s-surface-container)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]"><div className="h-36 w-full shrink-0 sm:h-40"><FeaturePreview feature={feature} groupId={group.id}/></div><div className="flex items-center justify-between px-1 pb-1 pt-2.5"><span className="text-[13px] font-semibold text-[var(--s-on-surface)]">{feature.name}</span><Icon name={feature.icon} palette={feature.color} className="h-4 w-4 opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100"/></div></Link>)}</section></div>;
}
