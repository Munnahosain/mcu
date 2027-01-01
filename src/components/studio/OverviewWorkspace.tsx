"use client";

import Link from "next/link";
import { ArrowUpRight, ImagePlus, History, Layers } from "lucide-react";
import { useGeneratorState } from "@/app/dashboard/GeneratorStateContext";
import NoteBoard from "@/features/noteboard/NoteBoard";

export default function OverviewWorkspace() {
  const { images } = useGeneratorState();
  const ready = images.filter((image) => image.status === "done" && image.metadata).length;
  const pending = images.filter((image) => image.status === "pending" || image.status === "generating").length;

  return <div className="overview-workspace">
    <section className="overview-summary" aria-labelledby="overview-title">
      <div className="overview-intro">
        <p className="studio-eyebrow">Creative workspace</p>
        <h1 id="overview-title" className="studio-editorial-title">Overview</h1>
        <p className="overview-description">Your metadata queue and creative board.</p>
      </div>
      <dl className="overview-counts" aria-label="Current metadata queue">
        <div><dt>Queued assets</dt><dd>{images.length}</dd></div>
        <div><dt>Pending</dt><dd>{pending}</dd></div>
        <div><dt>Ready</dt><dd>{ready}</dd></div>
      </dl>
      <nav className="overview-actions" aria-label="Workspace shortcuts">
        <Link href="/dashboard/generator"><ImagePlus size={16} /> Metadata <ArrowUpRight size={14} /></Link>
        <Link href="/dashboard/assets"><Layers size={16} /> Free assets <ArrowUpRight size={14} /></Link>
        <Link href="/dashboard/downloads"><History size={16} /> History <ArrowUpRight size={14} /></Link>
      </nav>
    </section>
    <section className="overview-board" aria-label="Creative board"><NoteBoard /></section>
  </div>;
}
