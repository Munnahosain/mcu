import type { Metadata } from "next";
import LatestWindowsDownload from "@/components/LatestWindowsDownload";
import MarketingChrome from "@/components/MarketingChrome";

export const metadata: Metadata = {
  title: "Download MCUSTOCK AI for Windows",
  description: "Download the latest official MCUSTOCK AI Windows installer.",
};

export default function DownloadPage() {
  return (
    <main className="min-h-screen overflow-x-clip bg-background text-foreground selection:bg-primary selection:text-white">
      <MarketingChrome />
      <LatestWindowsDownload />
      <footer className="border-t border-foreground/[0.08] px-4 py-8 text-center text-xs text-foreground/50 sm:px-6">
        MCUSTOCK AI · Official Windows release
      </footer>
    </main>
  );
}
