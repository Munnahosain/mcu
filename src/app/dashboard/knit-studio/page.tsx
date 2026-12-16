import type { Metadata } from "next";
import KnitStudio from "@/components/KnitStudio/KnitStudio";

export const metadata: Metadata = {
  title: "KnitCraft Studio | MCUSTOCK AI",
  description:
    "Design seamless knit stitch charts and export 100% pure vector SVG and EPS patterns.",
};

export default function KnitStudioPage() {
  return <KnitStudio />;
}
