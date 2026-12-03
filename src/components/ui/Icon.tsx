import type { CSSProperties, SVGProps } from "react";
import { ICON_PATHS } from "./icon-paths";

export type IconName = keyof typeof ICON_PATHS;
export type IconPalette = "orange" | "blue" | "pink" | "purple" | "teal" | "yellow" | "green" | "red";

const colorByMeaning: Partial<Record<IconName, IconPalette>> = {
  "activity": "green", "alert-circle": "red", "alert-triangle": "red", "badge-dollar-sign": "green", "bar-chart": "teal",
  "brain-circuit": "purple", "calendar": "blue", "calendar-clock": "teal", "calendar-days": "blue", "check": "green", "check-check": "green", "check-circle": "green", "check-square": "green",
  "cloud": "blue", "coins": "green", "credit-card": "green", "download": "blue", "download-cloud": "blue", "eraser": "red", "external-link": "blue", "eye": "blue", "eye-off": "blue",
  "file-image": "orange", "file-plus2": "green", "file-spreadsheet": "green", "folder": "yellow", "folder-open": "yellow", "github": "purple", "heart": "pink", "image": "blue", "image-icon": "blue", "image-plus": "blue",
  "instagram": "pink", "key": "yellow", "key-round": "yellow", "layout-dashboard": "teal", "layout-grid": "teal", "life-buoy": "blue", "mail": "blue", "message-circle": "blue", "message-square": "blue", "moon": "purple",
  "palette": "purple", "pen-tool": "orange", "pipette": "purple", "shield-alert": "red", "shield-check": "green", "sparkles": "purple", "star": "yellow", "sun": "yellow", "thumbs-down": "red", "thumbs-up": "green",
  "trash2": "red", "trending-down": "red", "trending-up": "green", "twitter": "blue", "user": "blue", "user-check": "green", "user-plus": "blue", "wand2": "purple", "wand-sparkles": "purple",
};

const paletteRotation: IconPalette[] = ["orange", "blue", "pink", "purple", "teal", "yellow", "green", "red"];

function getPalette(name: IconName, palette?: IconPalette): IconPalette {
  if (palette) return palette;
  if (colorByMeaning[name]) return colorByMeaning[name]!;
  const seed = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return paletteRotation[seed % paletteRotation.length];
}

type IconProps = SVGProps<SVGSVGElement> & {
  name: IconName;
  palette?: IconPalette;
  size?: number | string;
};

export default function Icon({
  name,
  palette: paletteOverride,
  size = 24,
  className,
  style,
  opacity: _opacity,
  fillOpacity: _fillOpacity,
  strokeOpacity: _strokeOpacity,
  strokeWidth: _strokeWidth,
  stroke: _stroke,
  fill: _fill,
  color: _color,
  filter: _filter,
  strokeDasharray: _strokeDasharray,
  strokeDashoffset: _strokeDashoffset,
  strokeLinecap: _strokeLinecap,
  strokeLinejoin: _strokeLinejoin,
  strokeMiterlimit: _strokeMiterlimit,
  ...props
}: IconProps) {
  // Fall back to a neutral glyph so one unknown name can never crash a whole page.
  const shapes = ICON_PATHS[name] ?? ICON_PATHS.grid;
  if (process.env.NODE_ENV !== "production" && !ICON_PATHS[name]) {
    console.warn(`[Icon] Unknown icon name "${String(name)}"`);
  }
  const palette = getPalette(name, paletteOverride);
  const safeClassName = (className ?? "")
    .split(/\s+/)
    .filter((token) => token && !/^(?:opacity-|drop-shadow|shadow-|blur-|animate-|stroke-)/.test(token))
    .join(" ");
  const safeStyle = { ...(style ?? {}), "--icon-body": `var(--c-${palette})` } as CSSProperties;
  {
    delete safeStyle.opacity;
    delete safeStyle.filter;
    delete safeStyle.boxShadow;
    delete safeStyle.textShadow;
  }
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      data-icon=""
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={safeClassName}
      aria-hidden={props["aria-label"] ? undefined : true}
      style={safeStyle}
      {...props}
    >
      {shapes.detail.map((d, index) => <path key={`detail-${index}`} d={d} transform="scale(0.09375)" fill={`var(--c-${palette}-2)`} data-tone="detail" />)}
      {shapes.body.map((d, index) => <path key={`body-${index}`} d={d} transform="scale(0.09375)" fill={`var(--c-${palette})`} data-tone="body" />)}
    </svg>
  );
}
