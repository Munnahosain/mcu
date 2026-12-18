# UI Hierarchy & Settings Panel Rules

Every studio, tool, dashboard page, and settings panel in this codebase follows one consistent layout and control hierarchy so users always know where to look.

## Page Layout
- **Left**: Things (layers, assets, templates) — when a tool has a dedicated left rail.
- **Centre**: Canvas / preview.
- **Right**: Inspector (`InspectorFrame`): header showing what is being edited, then icon tabs (`TabbedPanel`), then one primary button pinned at the bottom when applicable. On narrow screens (`< 768px`), the inspector collapses into a bottom sheet with the same tabs.
- **Top bar** (`TopBar`): max 4 visible actions (Undo, Redo, Save, primary action) + one overflow menu (`MoreHorizontal`) for secondary actions (New, Duplicate, Open, Export, etc.).
- **Bottom**: Timeline / status bar only when needed.

## The 10 Rules
1. **One job, one place.** A setting never appears twice.
2. **Tabs, not long scrolls.** Every inspector has 4–6 icon tabs; a tab shows only its group and should fit without scrolling.
3. **Shared tab vocabulary.** Use the exact tab names below across all tools:
   - `Create` — AI prompt, templates, generation.
   - `Layers` — Scene/canvas layers with thumbnails, drag reorder, show/hide, delete.
   - `Customize` — Scene-level look, text, speed, background.
   - `Style` / `Color` — Colours, palette, theme, stroke/fill. (Use `Color` when focused on colour swatches/recolouring; `Style` when combining visual styling.)
   - `Position` / `Layout` — Transform, alignment, spacing, grid, dimensions.
   - `Light` — Lighting angle, intensity, shadows, environment. (Never "Lighting".)
   - `Material` — Surface, metalness, roughness, bevel, depth.
   - `Camera` — Zoom, angle, perspective, FOV.
   - `Effects` — Filters, blur, glow, grain, post-processing.
   - `Motion` — Animation, keyframes, speed, easing.
   - `Media` — Images, video, audio, reference frames.
   - `Output` — Format, resolution, quality, render queue, export. (Never "Export" when Output covers render + export.)
4. **Hierarchy by size.** Primary items (prompt box, layer list, primary generate/export button) are visibly larger; secondary controls are compact.
5. **Basic first, Advanced folded.** Common settings are visible immediately; rare settings go inside one `Advanced` fold (`SettingsSection defaultOpen={false}`) at the bottom of the tab. Put presets before sliders where helpful (e.g. Look presets first, fine-tune sliders under `Advanced`).
6. **Contextual.** Show settings of the selected item only; when nothing is selected, show project/document settings.
7. **Icons vs text.** Use icon-only with `title` + `aria-label` when the icon is clear; use text only where an icon would be ambiguous.
8. **One control per input type:**
   - Number → `SliderRow` (slider + scrub/number box) or `NumberInput` / `ScrubField`
   - On/off → `ToggleRow` / `Switch`
   - Few options (2–5) → `SegmentedToggle`
   - Colour → `ColorField`
   - Long list → `<select>` (with `!` Tailwind overrides for global CSS)
   - Action → `ActionButton` / `IconButton`
9. **Every group has a Reset.** Provide a Reset icon button (`RotateCcw`) in the group header or section.
10. **Visual discipline.** Single-colour stroke icons only from `src/components/ui/kit-icons.tsx`, `.mono-icons` on every panel root, no gradients/glow/emoji, no "AI" look, use the app's existing CSS variables and fonts. **NEVER** import `@/components/ui/icon` or `@/components/ui/icon-compat` in panel files (it assigns a rainbow duotone palette per icon name).

## Empty States & Search
- **One-line empty states** (e.g. `"Select a layer"`, `"No layers yet"`), never multi-sentence paragraphs.
- **Ctrl+K settings search** (`SettingsSearch`): lets users type a setting name (e.g. `"blur"`) and jump directly to that tab and focus the control.

## New Feature Checklist
Before merging any new panel, setting, or tool:
- [ ] **Which tab** does this belong in (from the shared vocabulary)?
- [ ] **Basic or Advanced** (visible or inside the `Advanced` fold)?
- [ ] **Which control type** (from Rule 8)?
- [ ] **Icon or text** (icon-only with `title` + `aria-label` if clear)?
- [ ] **Has Reset** (`RotateCcw` button)?
- [ ] Uses `SettingsKit.tsx` + `kit-icons.tsx` + `.mono-icons` (no `icon-compat`, no hand-rolled range/select styles)?
