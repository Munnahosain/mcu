# MCUSTOCK design system

What the app uses today. Layout rules for panels are in `ui-rules.md`.

## Colour
Never type a hex value in a component. Use the theme variables, which follow light/dark and the chosen palette.
Defined in `src/styles/studio-tokens.css`.

| Use | Variable |
|---|---|
| Page | `--background` |
| Surface (panel, list) | `--card-bg`, border `--card-border` |
| Field | `--input-bg`, border `--input-border` |
| Text | `--foreground`, `--text-secondary`, `--text-muted` |
| Action, selection, focus | `--primary` |
| Text on the accent | `--s-on-accent` |
| Hover | `--hover-bg` |
| Warning, error | `--s-warning`, `--s-error` |

## Surfaces
- One bordered surface per working area (radius 16px), divided inside by 1px hairlines. No cards inside cards.
- Selection: a tint of `--primary` plus a 2px bar on the left.
- No CSS filters or SVG noise on large animated art.

## Type
| Role | Size / weight |
|---|---|
| Asset title | 16px / 600 |
| Body, fields | 13.5px / 400 |
| Rows, buttons, tabs | 12.5px / 600 |
| Meta, counts | 11–11.5px |
| Section label | 11.5px / 700, uppercase, 0.08em |

## Controls
- Settings panels: `components/ui/SettingsKit.tsx`.
- Icons: `components/ui/kit-icons.tsx`, with `.mono-icons` on the root.
- Buttons 32px high (radius 8px), icon buttons 30px with `aria-label` and `title`.
- Deleting asks first, in the app's own style, not a browser popup.

## Working pages
- Metadata workspace (`components/generator`) and History (`app/dashboard/downloads`) are the reference:
  a toolbar, a list on the left, the selected item on the right, one column on narrow screens.
- Every list has an empty state, a loading state and an error message.
- Previews keep the picture's aspect ratio. Where no picture exists, show text, not a placeholder image.
