/** The studio stays mounted on other pages; its keyboard shortcuts must not act from there. */
export function pressmarkHidden() {
  return !document.querySelector('.pm-root')?.getClientRects().length;
}
