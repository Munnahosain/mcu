import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

const PANEL_FILES = [
  "src/components/MotionStudio/MotionStudio.tsx",
  "src/components/MotionStudio/CustomizePanel.tsx",
  "src/components/IconStudio/IconStudio.tsx",
  "src/components/GridStudio/GridStudio.tsx",
  "src/components/KnitStudio/KnitStudio.tsx",
  "src/components/KnitStudio/KnitMockupView.tsx",
  "src/components/pattern-maker/components/PropertiesPanel.tsx",
  "src/components/pattern-maker/components/Header.tsx",
  "src/components/pattern-maker/PatternMakerApp.tsx",
  "src/components/dashboard/StudioShell.tsx",
  "src/components/dashboard/StudioControls.tsx",
  "src/components/dashboard/PatternView.tsx",
  "src/components/dashboard/InflateView.tsx",
  "src/components/dashboard/LogoGridView.tsx",
  "src/components/dashboard/LockupView.tsx",
  "src/components/dashboard/GridMakerView.tsx",
  "src/components/dashboard/GridRevealView.tsx",
  "src/components/dashboard/IconAuditView.tsx",
  "src/components/dashboard/ExportKitView.tsx",
  "src/components/dashboard/GuidelinesView.tsx",
  "src/components/dashboard/BentoBuilder.tsx",
  "src/components/dashboard/TypeboxInspector.tsx",
  "src/components/dashboard/TypeboxDesignPanel.tsx",
  "src/components/dashboard/TradingStudio.tsx",
  "src/app/splitter/page.tsx",
  "src/components/ImageTracePanel.tsx",
  "src/components/presentation/StrokeControls.tsx",
  "src/components/IconSlicePanel.tsx",
  "src/components/WorkspaceToolbar.tsx",
  "src/app/dashboard/ascii/page.tsx",
  "src/app/dashboard/prompts/page.tsx",
];

const violations = [];

for (const rel of PANEL_FILES) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) continue;
  const text = fs.readFileSync(full, "utf8");
  const lines = text.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    if (/from\s+["']@\/components\/ui\/(Icon|icon|icon-compat)["']/.test(line)) {
      violations.push(`${rel}:${lineNum}: Disallowed rainbow Icon/icon-compat import (use @/components/ui/kit-icons)`);
    }
  });

  // Check <input ... type="range" ...> in settings panels (excluding canvas scrubbers/mockups)
  for (const match of text.matchAll(/<input\b[\s\S]{0,400}?type=["']range["'][\s\S]{0,400}?>/g)) {
    const windowText = text.slice(match.index, match.index + 500);
    if (
      /motion-timeline-scrubber/.test(windowText) ||
      /aria-label=["'](Timeline|Zoom)["']/.test(windowText) ||
      rel.endsWith("KnitMockupView.tsx") ||
      rel.endsWith("IconStudio.tsx")
    ) {
      continue;
    }
    const lineNum = text.slice(0, match.index).split(/\r?\n/).length;
    violations.push(`${rel}:${lineNum}: Hand-rolled <input type="range"> (use SliderRow from @/components/ui/SettingsKit)`);
  }

  // Check <select ...> without ! Tailwind overrides or known styled classes
  for (const match of text.matchAll(/<select\b[\s\S]{0,400}?>/g)) {
    const windowText = text.slice(match.index, match.index + 500);
    if (/!|inputCls|selectCls|studio-select|motion-select|\{SELECT\}|\$\{SELECT\}|\{select\}/.test(windowText)) continue;
    const lineNum = text.slice(0, match.index).split(/\r?\n/).length;
    violations.push(`${rel}:${lineNum}: Unstyled <select> without ! Tailwind overrides (use ! overrides or ThemedSelect)`);
  }
}

if (violations.length > 0) {
  console.error("UI rules check failed:\n" + violations.map((v) => `  - ${v}`).join("\n"));
  process.exit(1);
}

console.log(`UI rules check passed across ${PANEL_FILES.length} studio/panel files.`);
