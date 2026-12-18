"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import * as htmlToImage from "html-to-image";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { ActionButton, IconButton, TabbedPanel, type TabbedPanelTab } from "@/components/ui/SettingsKit";
import { LayoutGrid, RotateCcw } from "@/components/ui/kit-icons";
import { itemId, payForDownload } from "@/lib/feature-credits";
import { PAGE_H, PAGE_W, buildGuidePages } from "@/lib/brand-guide";
import type { BrandLogo, BrandTheme } from "./bentoLogo";
import StudioShell, { EmptyLogoPrompt, downloadHref } from "./StudioShell";

export default function GuidelinesView({ logo, theme, brandName, constructionSrc, sketchSrc, onUploadClick, modeSwitch, logoSection }: {
  logo: BrandLogo | null;
  theme: BrandTheme | null;
  brandName: string;
  constructionSrc: string | null;
  sketchSrc: string | null;
  onUploadClick: () => void;
  modeSwitch: ReactNode;
  logoSection: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState("layout");
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const [dark, setDark] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState("");

  const pages = useMemo(
    () => (logo && theme ? buildGuidePages({ logo, theme, brandName, dark, constructionSrc, sketchSrc }, seed) : []),
    [logo, theme, brandName, dark, constructionSrc, sketchSrc, seed]
  );

  const renderPage = async (svg: string, ratio: number) => {
    const holder = document.createElement("div");
    holder.style.cssText = `position:fixed;left:-99999px;top:0;width:${PAGE_W}px;height:${PAGE_H}px`;
    holder.innerHTML = svg;
    document.body.appendChild(holder);
    try {
      return await htmlToImage.toPng(holder, { pixelRatio: ratio, width: PAGE_W, height: PAGE_H, style: { position: "static", left: "0", top: "0" } });
    } finally {
      holder.remove();
    }
  };

  const exportPdf = async () => {
    if (!pages.length) return;
    setIsExporting(true);
    try {
      if (!(await payForDownload("bento_generation", [itemId("guidelines", brandName, logo?.src, theme)]))) return;
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ orientation: "l", unit: "px", format: [PAGE_W, PAGE_H], compress: true });
      for (let i = 0; i < pages.length; i++) {
        setProgress(`Page ${i + 1} / ${pages.length}`);
        const png = await renderPage(pages[i], 1.5);
        if (i > 0) pdf.addPage([PAGE_W, PAGE_H], "l");
        pdf.addImage(png, "PNG", 0, 0, PAGE_W, PAGE_H);
      }
      const url = URL.createObjectURL(pdf.output("blob"));
      downloadHref(url, `${(brandName || "brand").toLowerCase().replace(/\s+/g, "-")}-brand-guidelines.pdf`);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      alert("Export failed.");
    } finally {
      setIsExporting(false);
      setProgress("");
    }
  };

  const tabs: TabbedPanelTab[] = [
    {
      id: "layout",
      label: "Layout",
      icon: <LayoutGrid className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-foreground">Guide</span>
            <IconButton label="Reset guide" onClick={() => { setDark(true); setSeed(Math.floor(Math.random() * 1e9)); }}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <ActionButton label="New layout" onClick={() => setSeed(Math.floor(Math.random() * 1e9))}>
            New layout
          </ActionButton>
          <SegmentedToggle<string>
            options={[{ id: "dark", label: "Dark" }, { id: "light", label: "Light" }]}
            value={dark ? "dark" : "light"}
            onChange={(v) => setDark(v === "dark")}
            size="md"
            className="w-full"
            ariaLabel="Guide theme"
          />
          <p className="studio-hud-label !whitespace-normal">Every click on New layout picks a different layout for each page. Brand name, logo and colours come from the Logo section.</p>
        </div>
      ),
    },
  ];

  return (
    <StudioShell
      modeSwitch={modeSwitch}
      subtitle="10-page brand style guide"
      exportDisabled={!pages.length}
      isExporting={isExporting}
      exportOptions={[{ label: "PDF (10 pages)", onClick: exportPdf }]}
      canvas={
        !logo || !theme ? (
          <EmptyLogoPrompt onUploadClick={onUploadClick} />
        ) : (
          <div className="w-full max-w-[880px]">
            <div className="grid grid-cols-2 gap-3">
              {pages.map((svg, i) => (
                <div key={i} className="overflow-hidden rounded-[8px] border border-[var(--s-outline-variant)] [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
              ))}
            </div>
            {progress && <p className="studio-hud-label mt-3">Rendering {progress}</p>}
          </div>
        )
      }
    >
      {logoSection}
      {logo && (
        <TabbedPanel
          tabs={tabs}
          activeId={activeTab}
          onChange={setActiveTab}
        />
      )}
    </StudioShell>
  );
}
