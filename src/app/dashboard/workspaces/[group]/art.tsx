// One object per tool that stands out of the top of its card. Drawn here, lit from the upper left.
import { useId, type ReactNode } from "react";

const shade = (id: string, from: string, to: string) => (
  <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop stopColor={from} /><stop offset="1" stopColor={to} /></linearGradient>
);
const ball = (id: string, light: string, mid: string, dark: string) => (
  <radialGradient id={id} cx="0.35" cy="0.3" r="0.75"><stop stopColor={light} /><stop offset="0.5" stopColor={mid} /><stop offset="1" stopColor={dark} /></radialGradient>
);

const ART: Record<string, ReactNode> = {
  "3d-icon-studio": <>
    <defs>{shade("a3t", "#fff3c4", "#ffb52e")}{shade("a3l", "#ff9d2b", "#e5540a")}{shade("a3r", "#e8670f", "#a52f06")}</defs>
    <path d="M100 22 164 56 100 90 36 56Z" fill="url(#a3t)" /><path d="M36 56 100 90V166L36 130Z" fill="url(#a3l)" /><path d="M164 56 100 90V166L164 130Z" fill="url(#a3r)" />
    <path d="M100 40 130 56 100 72 70 56Z" fill="#fff" opacity=".55" /><circle cx="170" cy="28" r="10" fill="url(#a3t)" /><circle cx="30" cy="150" r="7" fill="url(#a3l)" />
  </>,
  "bg-remover": <>
    <defs>{shade("bgs", "#ffd9a8", "#ff8a5b")}</defs>
    <g transform="rotate(-8 100 95)"><rect x="44" y="26" width="112" height="136" rx="14" fill="#fff" />
      {Array.from({ length: 30 }, (_, i) => <rect key={i} x={54 + (i % 5) * 18.4} y={36 + Math.floor(i / 5) * 19.3} width="18.4" height="19.3" fill={(i + Math.floor(i / 5)) % 2 ? "#dfe4ec" : "#fff"} />)}
      <circle cx="100" cy="78" r="25" fill="url(#bgs)" /><path d="M58 152c4-34 24-46 42-46s38 12 42 46Z" fill="#3b4a6b" /></g>
    <path d="M150 20v18M141 29h18" stroke="#fff" strokeWidth="6" strokeLinecap="round" /><path d="M36 128v12M30 134h12" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
  </>,
  bento: <>
    <defs>{shade("bn1", "#ffffff", "#cfd6ff")}{shade("bn2", "#ffd36b", "#ff9b2f")}{shade("bn3", "#7ef0d0", "#14a88a")}{shade("bn4", "#ff9ecb", "#e23f8c")}</defs>
    <g transform="rotate(-9 100 95)"><rect x="30" y="34" width="84" height="78" rx="16" fill="url(#bn1)" /><rect x="120" y="22" width="54" height="56" rx="14" fill="url(#bn2)" />
      <rect x="120" y="84" width="58" height="80" rx="14" fill="url(#bn3)" /><rect x="34" y="118" width="80" height="46" rx="14" fill="url(#bn4)" />
      <circle cx="56" cy="60" r="13" fill="#6b5cf6" /><path d="M46 92h52" stroke="#9aa3d8" strokeWidth="7" strokeLinecap="round" /></g>
  </>,
  "grid-generator": <>
    <defs>{shade("gr", "#ffffff", "#d7dcf5")}</defs>
    <path d="M100 30 182 82 100 140 18 82Z" fill="url(#gr)" /><path d="M18 82v14l82 58 82-58V82l-82 58Z" fill="#8c93c4" />
    <path d="M73 47 155 101M45.5 64.5 127.5 120.5M127 47 45 101M154.500 64.5 72.5 120.5" stroke="#a9b0dd" strokeWidth="3" />
    <path d="M100 30 127 47 100 65 73 47Z" fill="#ff5fa2" /><path d="M100 65 127 82 100 101 73 82Z" fill="#ffc533" /><path d="M154.500 64.5 182 82 155 101 127 82Z" fill="#35c8ff" />
  </>,
  palette: <>
    {["#ff4d5e", "#ff9f1c", "#ffd60a", "#2ec46f", "#2f9bff", "#8b5cf6"].map((c, i) => <g key={c} transform={`rotate(${-50 + i * 20} 100 162)`}><rect x="82" y="30" width="36" height="138" rx="10" fill={c} stroke="#fff" strokeWidth="3" /><rect x="90" y="40" width="20" height="26" rx="5" fill="#fff" opacity=".35" /></g>)}
    <circle cx="100" cy="158" r="8" fill="#fff" />
  </>,
  "knit-studio": <>
    <defs>{ball("kn", "#ffc2d9", "#ff5f98", "#b01e5a")}</defs>
    <path d="M128 140c30 8 44 26 18 34" fill="none" stroke="#ff7aab" strokeWidth="6" strokeLinecap="round" />
    <path d="M34 30 150 150M168 36 52 156" stroke="#f4d9a8" strokeWidth="9" strokeLinecap="round" /><circle cx="34" cy="30" r="9" fill="#fff" /><circle cx="168" cy="36" r="9" fill="#fff" />
    <circle cx="100" cy="100" r="60" fill="url(#kn)" />
    <g fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="4" strokeLinecap="round"><path d="M48 76c36 4 74 30 96 66M42 104c28 2 56 22 68 52M70 48c34 6 68 34 84 68M58 140c14-40 48-72 92-76M84 156c10-34 38-58 72-64M46 116c10-32 42-64 82-70" /></g>
  </>,
  typebox: <>
    <g fontFamily="var(--font-space-grotesk), system-ui" fontWeight="700" fontSize="112" letterSpacing="-8">
      {[10, 8, 6, 4, 2].map((d) => <text key={d} x={30 + d} y={134 + d} fill="#5a2bd1">Aa</text>)}
      <text x="30" y="134" fill="#fff">Aa</text>
    </g>
    <path d="M168 34v116M158 34h20M158 150h20" stroke="#ffe45c" strokeWidth="6" strokeLinecap="round" />
  </>,
  ascii: <>
    <defs>{ball("as", "#fff7c2", "#ffcf24", "#d17a00")}</defs>
    <circle cx="100" cy="94" r="68" fill="url(#as)" />
    {Array.from({ length: 81 }, (_, i) => { const x = 44 + (i % 9) * 14, y = 38 + Math.floor(i / 9) * 14, d = Math.hypot(x - 100, y - 94); return d < 64 ? <circle key={i} cx={x} cy={y} r={Math.max(0.6, ((x - 40 + y - 34) / 240) * 8)} fill="#2a1b00" opacity=".72" /> : null; })}
    <g fill="#fff" fontFamily="monospace" fontWeight="700" fontSize="20"><text x="12" y="52">#</text><text x="168" y="46">@</text><text x="170" y="146">%</text></g>
  </>,
  "aura-forge": <>
    <defs>{ball("au", "#ffffff", "#8ef0ff", "#6a3df0")}</defs>
    <circle cx="100" cy="94" r="52" fill="url(#au)" />
    <g fill="none" strokeLinecap="round"><ellipse cx="100" cy="94" rx="86" ry="30" stroke="#ff7ad9" strokeWidth="7" transform="rotate(-20 100 94)" strokeDasharray="190 60" /><ellipse cx="100" cy="94" rx="80" ry="46" stroke="#7dffd0" strokeWidth="4" transform="rotate(32 100 94)" strokeDasharray="120 80" /><ellipse cx="100" cy="94" rx="68" ry="68" stroke="#fff" strokeOpacity=".5" strokeWidth="2" strokeDasharray="40 30" /></g>
  </>,
  pressmark: <>
    <defs>{shade("pm", "#ffb36b", "#f0482c")}</defs>
    <g transform="rotate(-10 100 95)"><path d={`M${Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * Math.PI * 2, r = i % 2 ? 70 : 78; return `${(100 + Math.cos(a) * r).toFixed(1)} ${(94 + Math.sin(a) * r).toFixed(1)}`; }).join("L")}Z`} fill="#fff8e8" />
      <circle cx="100" cy="94" r="58" fill="url(#pm)" /><circle cx="100" cy="94" r="50" fill="none" stroke="#fff8e8" strokeWidth="2.5" strokeDasharray="5 5" />
      <circle cx="118" cy="76" r="13" fill="#ffe08a" /><path d="M58 122 88 80l18 24 12-15 26 33c-22 24-64 24-86 0Z" fill="#203a4f" /><path d="m80 91 8-11 8 11-8 4Z" fill="#fff" /></g>
  </>,
  "svg-motion": <>
    <defs>{shade("mo", "#3a4266", "#12162a")}</defs>
    <g transform="rotate(-14 42 70)"><rect x="38" y="42" width="128" height="26" rx="6" fill="url(#mo)" />{[0, 1, 2, 3].map((i) => <path key={i} d={`M${52 + i * 30} 42h15l-12 26H${40 + i * 30}Z`} fill="#fff" />)}</g>
    <rect x="42" y="72" width="128" height="88" rx="12" fill="url(#mo)" /><path d="M90 92v48l42-24Z" fill="#fff" />
    <circle cx="178" cy="38" r="8" fill="#ffd60a" /><circle cx="24" cy="150" r="6" fill="#7dffd0" />
  </>,
  "shader-studio": <>
    <defs>{ball("sh", "#ffffff", "#b58cff", "#3a1aa8")}{shade("sh2", "#4ff3ff", "#ff4fd8")}</defs>
    <path d="M102 24c42-4 74 28 70 66-3 30-24 30-30 50-8 28-52 34-78 14-24-18-42-34-34-66 9-36 30-61 72-64Z" fill="url(#sh)" />
    <path d="M42 112c34-30 60 14 92-8 18-12 24-30 36-34 2 8 3 14 2 20-3 30-24 30-30 50-8 28-52 34-78 14-10-8-18-19-22-42Z" fill="url(#sh2)" opacity=".75" />
    <ellipse cx="78" cy="58" rx="22" ry="12" fill="#fff" opacity=".8" transform="rotate(-30 78 58)" />
  </>,
  "kinetic-fx": <>
    <defs>{shade("kf", "#fff6a8", "#ffae00")}</defs>
    <g stroke="#fff" strokeWidth="7" strokeLinecap="round"><path d="M14 70h34M6 100h44M18 130h28" /></g>
    <path d="M120 18 62 106h34l-18 66 72-96h-38l26-58Z" fill="url(#kf)" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
    <circle cx="162" cy="126" r="9" fill="#7dffd0" /><circle cx="170" cy="44" r="6" fill="#ff7ad9" />
  </>,
  "map-studio": <>
    <defs>{ball("mp", "#d9fbff", "#2fb4ff", "#0a4aa8")}{shade("pn", "#ff8f7a", "#e0213a")}</defs>
    <circle cx="96" cy="104" r="64" fill="url(#mp)" />
    <path d="M52 74c18-14 34-4 46-8 8 14-6 20-18 24s-8 24-22 18-12-22-6-34ZM104 112c14-8 34-4 36 8s-12 14-14 28-20 12-18 0-14-28-4-36Z" fill="#46d17f" />
    <path d="M140 16c-19 0-33 14-33 33 0 24 33 54 33 54s33-30 33-54c0-19-14-33-33-33Z" fill="url(#pn)" /><circle cx="140" cy="49" r="12" fill="#fff" />
  </>,
};

export function ToolArt({ id, detailed = false }: { id: string; detailed?: boolean }) {
  const textureId = `relief-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return <svg viewBox="0 0 200 190" className="h-full w-full overflow-visible" aria-hidden="true">
    {detailed && <defs>
      <filter id={textureId} x="-8%" y="-8%" width="116%" height="116%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.32" numOctaves="3" seed="8" result="grain" />
        <feDiffuseLighting in="grain" surfaceScale="1.2" diffuseConstant="0.8" lightingColor="#ffffff" result="relief">
          <feDistantLight azimuth="225" elevation="55" />
        </feDiffuseLighting>
        <feComposite in="relief" in2="SourceAlpha" operator="in" result="maskedRelief" />
        <feBlend in="SourceGraphic" in2="maskedRelief" mode="soft-light" result="lit" />
        <feSpecularLighting in="grain" surfaceScale="0.7" specularConstant="0.16" specularExponent="18" lightingColor="#ffffff" result="shine">
          <feDistantLight azimuth="225" elevation="55" />
        </feSpecularLighting>
        <feBlend in="lit" in2="shine" mode="screen" result="finish" />
        <feComposite in="finish" in2="SourceAlpha" operator="in" />
      </filter>
    </defs>}
    <g filter={detailed ? `url(#${textureId})` : undefined}>{ART[id]}</g>
  </svg>;
}
