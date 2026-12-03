"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/ui/Icon";
import MarketingChrome from "@/components/MarketingChrome";

const workflow = [
  { step: "01", title: "Connect your models", text: "Save Groq, Gemini, OpenAI, Mistral, or OpenRouter keys once in Settings and choose a provider per workflow." },
  { step: "02", title: "Drop a batch", text: "Upload images, SVGs, or a market brief. The workspace keeps your queue, settings, and outputs together." },
  { step: "03", title: "Export the finished work", text: "Download metadata CSVs, prompt packs, transparent PNGs, SVG charts, GLB files, or turntable video." },
];

const tools = [
  { icon: "wand-sparkles", label: "01 / AI metadata", title: "Prepare stock-ready listings", text: "Generate titles, descriptions, categories, keywords, and prompts with your configured AI provider and batch workflow." },
  { icon: "box", label: "02 / 3D icon studio", title: "Turn SVGs into 3D assets", text: "Shape vector artwork with materials, lighting, and motion, then export supported image and 3D formats." },
  { icon: "film", label: "03 / SVG motion", title: "Animate vector artwork", text: "Work with SVG layers and a timeline to create motion graphics and export your result." },
  { icon: "eraser", label: "04 / Background remover", title: "Create transparent cutouts", text: "Process images in a batch using the configured online service or the downloaded local model." },
  { icon: "grid3-x3", label: "05 / Grid + Bento", title: "Compose visual layouts", text: "Build grid and bento compositions with reusable controls and exportable artwork." },
  { icon: "palette", label: "06 / Palette studio", title: "Build a color palette", text: "Extract and refine colors, then export reusable palette data and swatches." },
  { icon: "bar-chart", label: "07 / Trading studio", title: "Create data-led visuals", text: "Build and export market-chart visuals with the available templates and indicators." },
] as const;

const supportingTools = [
  ["image", "Photo Studio", "Prepare and edit product images"],
  ["sparkles", "Prompt Extractor", "Turn image references into useful prompts"],
  ["grid3-x3", "Mata Pattern Studio", "Build seamless textile patterns"],
  ["type", "Typebox", "Kinetic type, 3D distortions, and glass lettering"],
  ["calendar-days", "Events", "Seasonal event ideas and content planning"],
  ["binary", "ASCII vision", "Turn images into configurable ASCII compositions"],
  ["file-spreadsheet", "CSV + downloads", "Keep generated files and export history organized"],
  ["activity", "Analytics", "Review usage and workspace activity"],
  ["scissors", "Icon Splitter", "Separate individual icons from SVG sheets"],
] as const;

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    const desktop = (window as Window & { mcustockDesktop?: { isDesktop?: boolean } }).mcustockDesktop;
    if (desktop?.isDesktop) router.replace("/dashboard/generator");
  }, [router]);

  return (
    <main className="min-h-screen overflow-x-clip bg-background pb-20 text-foreground transition-colors duration-300 selection:bg-primary selection:text-white lg:pb-0">
      <MarketingChrome activePath="/" />

      <section className="relative mx-auto flex min-h-[calc(100vh-80px)] w-full max-w-7xl flex-col justify-center px-4 pb-16 pt-28 sm:px-6 lg:px-8">
        <div className="relative grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-20">
          <div>
            <h1 className="mt-7 max-w-4xl text-4xl font-black leading-[1.03] tracking-[-0.04em] text-foreground sm:text-6xl lg:text-7xl">
              Every creative studio in one <span className="text-primary">Windows workspace.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-foreground/70 sm:text-lg">
              MCUSTOCK brings image tools, metadata, prompts, vector design, layouts, typography, and exports together in one desktop app.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/download" className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-primary/90">
                <Icon name="download" className="h-4 w-4" /> Get the Windows app <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
              <span className="inline-flex items-center justify-center gap-2 rounded-full border border-foreground/15 bg-foreground/[0.03] px-5 py-3.5 text-sm font-semibold text-foreground/65"><Icon name="check-circle" className="h-4 w-4" /> Windows only · macOS version unavailable</span>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-foreground/55">
              {["Multi-provider AI", "Batch queues", "CSV + ZIP exports", "No vendor lock-in"].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5"><Icon name="check" className="h-3.5 w-3.5" />{item}</span>
              ))}
            </div>
          </div>

          <div className="relative overflow-hidden border border-foreground/10 bg-foreground/[0.025] p-3 sm:p-5">
            <div className="border border-foreground/10 bg-background/80">
              <div className="flex items-center justify-between border-b border-foreground/10 px-4 py-3">
                <div className="flex items-center gap-2 text-sm font-bold"><Icon name="image-plus" className="h-4 w-4" /> MCUSTOCK Studio</div>
                <span className="text-[11px] font-semibold text-foreground/50">Workspace</span>
              </div>
              <div className="grid min-h-[300px] grid-cols-[58px_1fr]">
                <div className="flex flex-col items-center gap-4 border-r border-foreground/10 bg-foreground/[0.025] py-5"><Icon name="sparkles" className="h-4 w-4" /><Icon name="box" className="h-4 w-4" /><Icon name="film" className="h-4 w-4" /><Icon name="palette" className="h-4 w-4" /><Icon name="eraser" className="h-4 w-4" /></div>
                <div className="flex flex-col p-4 sm:p-6">
                  <div className="flex items-center justify-between border-b border-foreground/10 pb-3"><span className="text-sm font-bold">Creative workspace</span><span className="text-xs text-foreground/45">Studios · Recent work</span></div>
                  <div className="mt-4 grid flex-1 grid-cols-2 gap-2 sm:grid-cols-3">
                    {["Metadata", "Photo", "Prompts", "Background", "3D icons", "Bento & Grid"].map((name, i) => <div key={name} className="flex min-h-16 items-center gap-2 border border-foreground/10 bg-foreground/[0.025] px-3 py-2"><span className={`h-2.5 w-2.5 rounded-sm ${["bg-primary", "bg-blue-400", "bg-amber-400", "bg-rose-400", "bg-orange-400", "bg-cyan-400"][i]}`} /><span className="text-xs font-semibold">{name}</span></div>)}
                  </div>
                  <div className="mt-4 flex items-center gap-2 border-t border-foreground/10 pt-3 text-[11px] text-foreground/50"><span className="h-2 w-2 rounded-full bg-primary" /> Select a studio to start creating</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="border-y border-foreground/[0.07] bg-foreground/[0.018]">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="max-w-2xl"><p className="text-sm font-semibold text-primary">The full toolkit</p><h2 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">Every step after the upload.</h2><p className="mt-4 text-sm leading-relaxed text-foreground/65">Use one tool or connect several. Each surface is built for a repeated creator workflow, not a one-off demo.</p></div>
          <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-6">
            {tools.map(({ icon, label, title, text }, index) => <article key={title} className={`group relative overflow-hidden border border-foreground/[0.1] bg-background/60 p-6 ${index === 0 ? "lg:col-span-4 lg:row-span-2 lg:p-8" : "lg:col-span-2"}`}><div className="absolute right-5 top-5 text-5xl font-black tracking-[-0.08em] text-foreground/[0.045]">{String(index + 1).padStart(2, "0")}</div><div className="flex h-10 w-10 items-center justify-center border border-primary/25 bg-primary/[0.08]"><Icon name={icon} className="h-5 w-5" /></div><p className="mt-8 text-[10px] font-bold uppercase tracking-[0.18em] text-primary">{label}</p><h3 className={`${index === 0 ? "mt-3 text-2xl sm:text-3xl" : "mt-2 text-lg"} font-extrabold tracking-tight`}>{title}</h3><p className={`${index === 0 ? "mt-4 max-w-xl text-base" : "mt-3 text-sm"} leading-relaxed text-foreground/62`}>{text}</p></article>)}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-start"><div><p className="text-sm font-semibold text-primary">Also in the workspace</p><h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Small tools that finish the job.</h2><p className="mt-4 text-sm leading-relaxed text-foreground/65">When the main asset is ready, these focused surfaces help you package, plan, and polish it.</p></div><div className="grid gap-3 sm:grid-cols-2">{supportingTools.map(([icon, title, text]) => <div key={title} className="group flex gap-3 border-b border-foreground/[0.1] py-4"><span className="flex h-9 w-9 shrink-0 items-center justify-center"><Icon name={icon} className="h-5 w-5" /></span><div><h3 className="text-sm font-extrabold">{title}</h3><p className="mt-1 text-xs leading-relaxed text-foreground/60">{text}</p></div></div>)}</div></div>
      </section>

      <section className="border-y border-foreground/[0.07] bg-primary/[0.045]"><div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8"><div className="max-w-2xl"><p className="text-sm font-semibold text-primary">A repeatable workflow</p><h2 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">Make the process feel lighter.</h2></div><div className="mt-12 grid gap-5 md:grid-cols-3">{workflow.map((item) => <div key={item.step} className="border-l-2 border-primary/30 pl-5"><span className="text-4xl font-black text-primary/30">{item.step}</span><h3 className="mt-3 text-lg font-extrabold">{item.title}</h3><p className="mt-2 text-sm leading-relaxed text-foreground/65">{item.text}</p></div>)}</div></div></section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8"><div className="overflow-hidden border border-primary/25 bg-primary/[0.06] p-8 sm:p-14"><p className="text-sm font-semibold text-primary">MCUSTOCK for Windows</p><h2 className="mx-auto mt-3 max-w-3xl text-3xl font-black tracking-tight sm:text-5xl">One workspace for the work behind every asset.</h2><p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-foreground/70">Explore the Windows app, supported studios, and current installer details on the download page.</p><div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row"><Link href="/download" className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-bold text-white"><Icon name="download" className="h-4 w-4" /> Get Windows app <Icon name="arrow-right" className="h-4 w-4" /></Link><Link href="/pricing" className="inline-flex items-center justify-center gap-2 rounded-full border border-foreground/20 bg-background/50 px-7 py-3.5 text-sm font-bold hover:border-primary hover:text-primary">Compare plans</Link></div></div></section>

      <footer className="border-t border-foreground/[0.08] px-4 py-10 sm:px-6 lg:px-8"><div className="mx-auto flex max-w-7xl flex-col gap-5 text-xs text-foreground/55 sm:flex-row sm:items-center sm:justify-between"><p>MCUSTOCK AI · Creative software for Windows.</p><div className="flex flex-wrap gap-4 font-bold"><Link href="/docs" className="hover:text-primary">Docs</Link><Link href="/pricing" className="hover:text-primary">Pricing</Link><Link href="/download" className="hover:text-primary">Windows app</Link></div></div></footer>
+    </main>
  );
}
