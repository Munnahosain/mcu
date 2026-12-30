/** Opening and closing a tool. The zone card grows into the page; leaving shrinks the page away. */
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let cover: HTMLElement | null = null;

/** Grows a copy of the card over the window, then calls `go`. The cover stays until the new page is in. */
export function openFromCard(card: HTMLElement, background: string, go: () => void) {
  if (calm()) return go();
  cover?.remove();
  const from = card.getBoundingClientRect();
  const sheet = document.createElement("div");
  cover = sheet;
  sheet.setAttribute("aria-hidden", "true");
  sheet.style.cssText = `position:fixed;z-index:70;display:flex;align-items:center;justify-content:center;overflow:hidden;background:${background};`;
  const art = card.querySelector(".zone-art svg")?.cloneNode(true) as SVGElement | undefined;
  if (art) {
    art.setAttribute("style", "width:220px;height:210px;overflow:visible");
    sheet.appendChild(art);
    art.animate([{ transform: "scale(.7) rotate(-6deg)" }, { transform: "scale(1.15) rotate(3deg)" }, { transform: "scale(1)" }], { duration: 620, easing: EASE });
  }
  document.body.appendChild(sheet);
  sheet.animate(
    [
      { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, borderRadius: "34px" },
      { left: "0px", top: "0px", width: `${window.innerWidth}px`, height: `${window.innerHeight}px`, borderRadius: "0px" },
    ],
    { duration: 430, easing: EASE, fill: "forwards" },
  ).onfinish = go;
  // A page that never arrives must not leave the window covered.
  window.setTimeout(() => sheet.remove(), 8000);
}

let leaving: Animation | null = null;

/** Shrinks the page away before going somewhere else. */
export function closePage(page: HTMLElement | null, go: () => void) {
  if (!page || calm()) return go();
  leaving?.cancel();
  const out = page.animate(
    [{ opacity: 1, clipPath: "inset(0% 0% 0% 0% round 0px)" }, { opacity: 0, clipPath: "inset(9% 12% 9% 12% round 40px)" }],
    { duration: 220, easing: "ease-in", fill: "forwards" },
  );
  leaving = out;
  out.onfinish = go;
  window.setTimeout(() => out.cancel(), 4000);
}

/** Brings the new page in. `level` 0 is a menu page, 1 is a tool. */
export function showPage(page: HTMLElement | null, level: number, before: number) {
  leaving?.cancel();
  leaving = null;
  const sheet = cover;
  cover = null;
  if (sheet) sheet.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, delay: 140, easing: "ease-out", fill: "forwards" }).onfinish = () => sheet.remove();
  if (!page || calm()) return;
  // Only opacity and clipping for tools: a transform would move their fixed side panels.
  const from: Keyframe =
    level > before ? { opacity: 0, clipPath: "inset(9% 12% 9% 12% round 40px)" }
    : level < before ? { opacity: 0, transform: "scale(1.05)" }
    : level ? { opacity: 0, clipPath: "inset(3% 0% 0% 0% round 18px)" }
    : { opacity: 0, transform: "translateY(18px)" };
  const to: Keyframe = { opacity: 1, ...(from.clipPath ? { clipPath: "inset(0% 0% 0% 0% round 0px)" } : {}), ...(from.transform ? { transform: "none" } : {}) };
  page.animate([from, to], { duration: 460, delay: sheet ? 100 : 0, easing: EASE, fill: "backwards" });
}
