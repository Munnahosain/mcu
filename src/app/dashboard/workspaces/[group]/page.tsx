import Link from "next/link";
import { notFound } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { DASHBOARD_NAVIGATION, findDashboardGroup, type DashboardFeature } from "@/lib/dashboard-navigation";
import { StudioHud, StudioTopbarBadge } from "@/components/studio/StudioSlots";
import SystemCareShell from "@/components/dashboard/SystemCareShell";
import SystemCareHome from "@/components/dashboard/SystemCareHome";

function PhotoPreview({ image, alt, position = "center" }: { image: string; alt: string; position?: string }) {
  return <div role="img" aria-label={alt} className="relative h-full w-full overflow-hidden rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]">
    <div aria-hidden="true" className="absolute inset-0 bg-cover transition-transform duration-500 group-hover:scale-[1.035]" style={{ backgroundImage: `url("${image}")`, backgroundPosition: position }} />
    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#080d16]/50 via-transparent to-white/5" />
  </div>;
}

export function generateStaticParams() {
  return DASHBOARD_NAVIGATION.flatMap((item) => item.type === "group" ? [{ group: item.id }] : []);
}

function MotionPreview() {
  return <PhotoPreview image="/studio-thumbnails/motion-light.jpg" alt="Long-exposure light trails for Motion Studio" />;
}

function ShaderPreview() {
  return <PhotoPreview image="/studio-thumbnails/shader-wave.jpg" alt="Flowing blue and magenta abstract light for Shader Studio" />;
}

function KineticPreview() {
  return <PhotoPreview image="/studio-thumbnails/kinetic-lights.jpg" alt="Orange and blue LED light trails for Kinetic FX" />;
}

function DataPreview() {
  return <PhotoPreview image="/studio-thumbnails/data-map.jpg" alt="City map and planning notes for Data Studio" />;
}

function CarePreview({ kind }: { kind: "cleanup-temp" | "cleanup-browser" | "cleanup-app" | "storage" | "large" | "duplicates" | "startup" | "security" | "system-status" | "smart-scan" | "downloads" | "applications" | "assistant" | "settings" | "history" }) {
  const images: Record<string, { src: string; alt: string }> = {
    "smart-scan": { src: "/system-care-thumbnails/smart-scan.jpg", alt: "Clean desktop setup representing a device smart scan" },
    "cleanup-temp": { src: "/system-care-thumbnails/temporary-files.jpg", alt: "Windows desktop and recycle bin representing temporary files" },
    "cleanup-browser": { src: "/system-care-thumbnails/browser-cache.jpg", alt: "Browser website open on a laptop" },
    "cleanup-app": { src: "/system-care-thumbnails/app-cache.png", alt: "Desktop and phone showing applications" },
    applications: { src: "/studio-thumbnails/bento-workspace.jpg", alt: "Applications open on a design workstation" },
    assistant: { src: "/studio-thumbnails/aura-flow.jpg", alt: "Abstract light suggesting an AI assistant" },
    settings: { src: "/studio-thumbnails/palette-paint.jpg", alt: "A palette of preferences and color options" },
    storage: { src: "/system-care-thumbnails/storage-map.jpg", alt: "External solid state drive representing storage" },
    large: { src: "/system-care-thumbnails/large-files.jpg", alt: "Storage device and memory cards representing large files" },
    duplicates: { src: "/system-care-thumbnails/duplicates.jpg", alt: "Photography equipment representing duplicate image review" },
    downloads: { src: "/system-care-thumbnails/old-downloads.jpg", alt: "Older desktop files and recycle bin" },
    startup: { src: "/system-care-thumbnails/startup-apps.jpg", alt: "Windows startup screen" },
    "system-status": { src: "/system-care-thumbnails/system-status.jpg", alt: "Computer motherboard representing system status" },
    history: { src: "/system-care-thumbnails/cleanup-history.jpg", alt: "Calendar page representing cleanup history" },
    security: { src: "/system-care-thumbnails/security-check.jpg", alt: "Digital security and protection" },
  };
  const image = images[kind];
  return <PhotoPreview image={image.src} alt={image.alt} />;
}

function DesignPreview({ feature }: { feature: DashboardFeature }) {
  const previews: Record<string, { image: string; alt: string; position?: string }> = {
    "/dashboard/3d-icon-studio": { image: "/studio-thumbnails/icon-3d.jpg", alt: "Glossy 3D object render for 3D Icon Studio" },
    "/dashboard/bg-remover": { image: "/studio-thumbnails/bg-cutout.jpg", alt: "Studio portrait for background removal" },
    "/dashboard/bento": { image: "/studio-thumbnails/bento-workspace.jpg", alt: "Design workstation with interface layouts for Bento" },
    "/dashboard/grid-generator": { image: "/studio-thumbnails/grid-architecture.jpg", alt: "Architectural grid pattern for Grid" },
    "/dashboard/palette": { image: "/studio-thumbnails/palette-paint.jpg", alt: "Rich paint colors on an artist palette" },
    "/dashboard/knit-studio": { image: "/studio-thumbnails/knit-texture.jpg", alt: "Close-up of colorful knitted yarn" },
    "/dashboard/typebox": { image: "/studio-thumbnails/type-letterpress.jpg", alt: "Letterpress type blocks for Typebox" },
    "/dashboard/ascii": { image: "/studio-thumbnails/raster-camera.jpg", alt: "Camera lens and photography for Raster Lab" },
    "/dashboard/aura-forge": { image: "/studio-thumbnails/aura-flow.jpg", alt: "Colorful flowing abstract art for Aura Forge" },
  };
  const preview = previews[feature.href];
  return preview ? <PhotoPreview image={preview.image} alt={preview.alt} position={preview.position} /> : <PhotoPreview image="/studio-thumbnails/bento-workspace.jpg" alt={`${feature.name} creative workspace`} />;
}

function FeaturePreview({ feature, groupId }: { feature: DashboardFeature; groupId: string }) {
  if (feature.preview === "data") return <DataPreview />;
  if (feature.preview === "motion") return <MotionPreview />;
  if (feature.preview === "shader") return <ShaderPreview />;
  if (feature.href.endsWith("/kinetic-fx")) return <KineticPreview />;
  if (groupId === "care" && feature.preview && ["cleanup-temp", "cleanup-browser", "cleanup-app", "storage", "large", "duplicates", "startup", "security", "system-status", "smart-scan", "downloads", "applications", "assistant", "settings", "history"].includes(feature.preview)) return <CarePreview kind={feature.preview as Parameters<typeof CarePreview>[0]["kind"]} />;
  if (groupId === "design") return <DesignPreview feature={feature} />;
  return <div className={`relative flex h-full items-center justify-center overflow-hidden rounded-lg border border-[var(--s-outline-variant)] ${groupId === "design" ? "bg-[var(--s-surface-container)]" : "bg-[var(--s-surface-low)]"}`}>
    <div aria-hidden="true" className="absolute inset-0 opacity-45" style={{ backgroundImage: "radial-gradient(circle, color-mix(in srgb, var(--primary) 25%, transparent) 1px, transparent 1px)", backgroundSize: "16px 16px" }} />
    <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] shadow-sm">
      <Icon name={feature.icon} palette={feature.color} className="h-8 w-8" />
    </div>
  </div>;
}

function CareWorkspaceOverview() {
  return <SystemCareShell><SystemCareHome /></SystemCareShell>;
}

export default async function DashboardWorkspaceOverview({ params }: { params: Promise<{ group: string }> }) {
  const { group: groupId } = await params;
  const group = findDashboardGroup(groupId);
  if (!group) notFound();

  if (group.id === "care") return <>
    <StudioTopbarBadge><span className="studio-chip">{group.children.length} tools</span></StudioTopbarBadge>
    <StudioHud left={<span className="studio-hud-label">{group.name}</span>} showInspectorToggle={false} />
    <CareWorkspaceOverview />
  </>;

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
