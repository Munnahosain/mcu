// Scrapbook stickers, drawn here. Each is a paper cut-out or a marker doodle.
import type { ReactNode } from "react";
import { THINGS } from "./things";

const marker = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;
const cut = { stroke: "#fff", strokeWidth: 7, strokeLinejoin: "round", paintOrder: "stroke" } as const;

export const STICKERS: Record<string, ReactNode> = {
  pin: <><ellipse cx="62" cy="86" rx="20" ry="6" fill="#000" opacity=".18" /><path d="M50 58 46 88" stroke="#8d949e" strokeWidth="4" strokeLinecap="round" /><path d="M34 20h32l-5 24c8 4 12 10 12 16H27c0-6 4-12 12-16Z" fill="#e0302f" /><ellipse cx="50" cy="20" rx="17" ry="7" fill="#ff6a5f" /><path d="M42 26l3 18" stroke="#fff" strokeOpacity=".55" strokeWidth="5" strokeLinecap="round" /></>,
  tape: <><path d="M6 36 10 32 7 40 12 44 7 50 11 56 8 64 92 66 95 58 90 52 95 46 91 40 94 34Z" fill="#ecd48a" opacity=".82" /><path d="M14 44h72M14 56h70" stroke="#fff" strokeOpacity=".35" strokeWidth="3" /></>,
  clip: <path d="M38 24v48a14 14 0 0 0 28 0V22a10 10 0 0 0-20 0v46a4 4 0 0 0 8 0V30" {...marker} stroke="#8b93a1" strokeWidth="5" />,
  heart: <path d="M50 84C22 66 10 50 14 34c5-18 28-18 36-2 8-16 31-16 36 2 4 16-8 32-36 50Z" fill="#ff4f7b" {...cut} />,
  star: <path d="m50 8 12 27 29 3-22 20 6 29-25-15-25 15 6-29L9 38l29-3Z" fill="#ffc62e" {...cut} />,
  bulb: <><path d="M50 14c-16 0-27 11-27 26 0 10 6 15 10 22v8h34v-8c4-7 10-12 10-22 0-15-11-26-27-26Z" fill="#ffdc4a" {...cut} /><path d="M39 78h22M42 86h16" stroke="#444b57" strokeWidth="6" strokeLinecap="round" /><path d="M42 44l8 10 8-10M50 54v16" {...marker} stroke="#8a5a00" strokeWidth="3" /></>,
  pinBlue: <><ellipse cx="60" cy="84" rx="22" ry="7" fill="#000" opacity=".2" /><circle cx="50" cy="46" r="28" fill="#2447c9" /><circle cx="50" cy="42" r="20" fill="#3b66ee" /><ellipse cx="42" cy="34" rx="8" ry="5" fill="#fff" opacity=".65" /></>,
  pinRed: <><ellipse cx="60" cy="84" rx="22" ry="7" fill="#000" opacity=".2" /><circle cx="50" cy="46" r="28" fill="#b3121f" /><circle cx="50" cy="42" r="20" fill="#e3303d" /><ellipse cx="42" cy="34" rx="8" ry="5" fill="#fff" opacity=".65" /></>,
  binder: <><path d="M36 44 30 14h14l4 30M64 44l6-30H56l-4 30" {...marker} stroke="#aeb4bf" strokeWidth="4" /><path d="M24 42h52l8 36H16Z" fill="#17181c" /><path d="M28 48h44" stroke="#fff" strokeOpacity=".25" strokeWidth="4" /></>,
  washiStripe: <><path d="M4 34h92l-5 8 5 8-5 8 5 8H4l5-8-5-8 5-8Z" fill="#7fc6c0" opacity=".85" /><path d="M20 34 6 66M42 34 28 66M64 34 50 66M86 34 72 66" stroke="#fff" strokeOpacity=".6" strokeWidth="6" /></>,
  washiDot: <><path d="M4 34h92l-5 8 5 8-5 8 5 8H4l5-8-5-8 5-8Z" fill="#f29ab0" opacity=".85" />{[18, 38, 58, 78].map((x) => <circle key={x} cx={x} cy="50" r="5" fill="#fff" opacity=".8" />)}</>,
  play: <><circle cx="50" cy="50" r="40" fill="#ff5436" {...cut} /><path d="M40 30v40l32-20Z" fill="#fff" /></>,
  cursor: <path d="M26 12v66l18-17 12 27 13-6-12-25h25Z" fill="#ffd21f" stroke="#1c1d22" strokeWidth="4" strokeLinejoin="round" />,
  windows: <>{[8, 38, 68].map((x, i) => <g key={x}><rect x={x} y="38" width="24" height="24" fill="#ffd21f" stroke="#1c1d22" strokeWidth="2.5" />{i === 0 ? <path d="M13 56h14" stroke="#1c1d22" strokeWidth="3" /> : i === 1 ? <rect x="43" y="44" width="14" height="12" fill="none" stroke="#1c1d22" strokeWidth="3" /> : <path d="m74 44 12 12m0-12L74 56" stroke="#1c1d22" strokeWidth="3" />}</g>)}</>,
  plane: <><path d="M14 46 90 14 70 82 50 62 38 76l2-22Z" fill="#fff" stroke="#2b2d33" strokeWidth="3.5" strokeLinejoin="round" /><path d="M40 54 90 14 50 62M8 92c4-12 12-18 22-20" {...marker} stroke="#2b2d33" strokeWidth="3" strokeDasharray="5 6" /></>,
  dashArrow: <><path d="M8 66c18-34 46-42 76-22" {...marker} stroke="#2b2d33" strokeWidth="4" strokeDasharray="9 8" /><path d="m68 44 17 1-6-17" {...marker} stroke="#2b2d33" strokeWidth="4" /></>,
  curl: <><path d="M16 16c34-4 56 14 52 34-3 15-24 12-20-1 5-15 34-4 30 34" {...marker} stroke="#2b2d33" strokeWidth="4" /><path d="m66 74 12 11 9-14" {...marker} stroke="#2b2d33" strokeWidth="4" /></>,
  splat: <><path d="M48 26c10-18 16 6 30 4s2 16 12 24-12 10-10 24-18 0-28 12-10-10-26-8 0-16-14-24 10-12 6-26 20 4 30-6Z" fill="#17181c" />{[[14, 18, 4], [88, 22, 6], [84, 86, 3], [12, 80, 5]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#17181c" />)}</>,
  paperStar: <><path d="m50 6 12 28 30 3-23 20 7 30-26-16-26 16 7-30L8 37l30-3Z" fill="#f1eee6" {...cut} /><path d="M36 42h28M32 50h36M38 58h24M42 34h16" stroke="#6b6a66" strokeWidth="2.5" strokeDasharray="7 3 3 2" /></>,
  chat: <><path d="M12 24h76v42H50L30 84l4-18H12Z" fill="#fff" stroke="#2b2d33" strokeWidth="3.5" strokeLinejoin="round" />{[34, 50, 66].map((x) => <circle key={x} cx={x} cy="45" r="5" fill="#2b2d33" />)}</>,
  smile: <><circle cx="50" cy="50" r="40" fill="#ffd21f" {...cut} /><circle cx="37" cy="42" r="5" fill="#222" /><circle cx="63" cy="42" r="5" fill="#222" /><path d="M32 60c8 16 28 16 36 0" {...marker} stroke="#222" strokeWidth="6" /></>,
  camera: <><rect x="10" y="30" width="80" height="52" rx="10" fill="#2f3138" {...cut} /><path d="M32 30l6-12h24l6 12Z" fill="#2f3138" /><circle cx="50" cy="56" r="18" fill="#9fd4ff" stroke="#fff" strokeWidth="5" /><circle cx="76" cy="42" r="4" fill="#ff5436" /></>,
  pencilArt: <g transform="rotate(45 50 50)"><rect x="40" y="6" width="20" height="14" fill="#ff8aa0" /><rect x="40" y="20" width="20" height="54" fill="#ffc62e" /><path d="M50 20v54" stroke="#e0a100" strokeWidth="6" /><path d="M40 74h20L50 96Z" fill="#f0d2a8" /><path d="m46 87 4 9 4-9Z" fill="#222" /></g>,
  eye: <><path d="M8 50c20-30 64-30 84 0-20 30-64 30-84 0Z" fill="#f3efe6" stroke="#222" strokeWidth="3" /><circle cx="50" cy="50" r="17" fill="#5b4636" /><circle cx="50" cy="50" r="8" fill="#111" /><circle cx="56" cy="44" r="5" fill="#fff" /></>,
  idea: <><path d="M10 22h80v44H46L28 82l4-16H10Z" fill="#fff8d6" stroke="#d98a00" strokeWidth="3.5" strokeLinejoin="round" /><text x="50" y="52" textAnchor="middle" fontSize="24" fontFamily="var(--nb-hand)" fontWeight="700" fill="#b06a00">IDEA!</text></>,
  stamp: <g transform="rotate(-10 50 50)" opacity=".9"><circle cx="50" cy="50" r="40" fill="none" stroke="#c23b2e" strokeWidth="4" /><circle cx="50" cy="50" r="32" fill="none" stroke="#c23b2e" strokeWidth="1.5" strokeDasharray="4 3" /><text x="50" y="56" textAnchor="middle" fontSize="15" fontWeight="800" letterSpacing="1" fill="#c23b2e">APPROVED</text></g>,
  crown: <path d="M14 72 10 30l24 18 16-30 16 30 24-18-4 42Z" fill="#ffb42e" {...cut} />,
  coffee: <><circle cx="50" cy="50" r="34" fill="none" stroke="#8b5a2b" strokeWidth="6" opacity=".35" /><path d="M22 66c-8-18-2-40 18-48M70 80c-10 6-24 6-34 0" {...marker} stroke="#8b5a2b" strokeWidth="3" opacity=".3" /></>,
  sparkle: <path d="M42 12c4 20 10 28 30 32-20 4-26 12-30 32-4-20-10-28-30-32 20-4 26-12 30-32Zm34 48c2 9 5 13 14 15-9 2-12 6-14 15-2-9-5-13-14-15 9-2 12-6 14-15Z" fill="#7c5cff" />,
  arrow: <path d="M12 70C28 26 58 18 84 38M66 38l19 2-6-19" {...marker} stroke="#e05a2b" strokeWidth="6" />,
  circle: <path d="M62 22C36 14 10 30 12 52s30 32 54 26 30-30 14-46C66 18 34 20 22 34" {...marker} stroke="#2563eb" strokeWidth="4" />,
  underline: <path d="M8 48c28-8 56-10 84-6M18 62c22-6 44-7 62-4" {...marker} stroke="#d6362b" strokeWidth="6" />,
  burst: <path d="M50 8v22M80 20 66 38M20 20l14 18" {...marker} stroke="#e8930c" strokeWidth="7" />,
  check: <path d="M14 54c10 6 18 14 22 24 14-28 30-46 52-60" {...marker} stroke="#1d9a55" strokeWidth="9" />,
  question: <><path d="M32 30c2-24 40-24 38 0-1 14-20 14-20 34" {...marker} stroke="#e8930c" strokeWidth="9" /><circle cx="50" cy="84" r="6" fill="#e8930c" /></>,
};

export function StickerArt({ name }: { name: string }) {
  return <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true">{THINGS[name] ?? STICKERS[name]}</svg>;
}
