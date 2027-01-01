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
  sheet.style.cssText = `position:fixed;z-index:70;pointer-events:none;display:flex;align-items:center;justify-content:center;overflow:hidden;background:${background};`;
  const art = card.querySelector(".zone-art svg")?.cloneNode(true) as SVGElement | undefined;
  if (art) {
    art.setAttribute("style", "width:220px;height:210px;overflow:visible");
    sheet.appendChild(art);
    art.animate([{ transform: "scale(.9)" }, { transform: "scale(1)" }], { duration: 220, easing: EASE });
  }
  document.body.appendChild(sheet);
  sheet.animate(
    [
      { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, borderRadius: "34px" },
      { left: "0px", top: "0px", width: `${window.innerWidth}px`, height: `${window.innerHeight}px`, borderRadius: "0px" },
    ],
    { duration: 220, easing: EASE, fill: "forwards" },
  ).onfinish = () => { if (cover === sheet && sheet.isConnected) go(); };
  // A page that never arrives must not leave the window covered.
  window.setTimeout(() => sheet.remove(), 8000);
}

/** Only dismiss the optional card overlay. Route content stays visible throughout navigation. */
export function finishCardTransition() {
  const sheet = cover;
  cover = null;
  if (sheet) sheet.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: "ease-out", fill: "forwards" }).onfinish = () => sheet.remove();
}
