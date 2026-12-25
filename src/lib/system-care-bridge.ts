export function missingSystemCareBridgeMessage() {
  if (typeof window === "undefined" || !window.mcustockDesktop?.isDesktop) {
    return "System Care needs the Windows desktop app. Open it to scan this device.";
  }
  return "This desktop app version does not include System Care yet. Update and restart MCUSTOCK to enable native scans.";
}
