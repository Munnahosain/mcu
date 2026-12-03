"use client";

import { useEffect, useState } from "react";

type WindowAction = "minimize" | "toggle-maximize" | "close";

export default function DesktopWindowControls() {
  const [enabled, setEnabled] = useState(false);
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const desktop = window.mcustockDesktop;
    if (!desktop?.isDesktop || !desktop.customTitleBar) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEnabled(true);
    void desktop.getWindowState?.().then((state) => setMaximized(state.maximized)).catch(() => undefined);
    return desktop.onWindowMaximizedChange?.(setMaximized);
  }, []);

  if (!enabled) return null;

  const run = (action: WindowAction) => {
    void window.mcustockDesktop?.windowControl?.(action).then((state) => {
      if (state) setMaximized(state.maximized);
    }).catch(() => undefined);
  };

  return (
    <div className="desktop-window-controls" data-no-drag role="group" aria-label="Window controls">
      <button type="button" className="desktop-window-button" onClick={() => run("minimize")} aria-label="Minimize window" title="Minimize">
        <span className="desktop-window-glyph desktop-window-minimize" aria-hidden="true" />
      </button>
      <button type="button" className="desktop-window-button" onClick={() => run("toggle-maximize")} aria-label={maximized ? "Restore window" : "Maximize window"} title={maximized ? "Restore" : "Maximize"}>
        <span className={`desktop-window-glyph ${maximized ? "desktop-window-restore" : "desktop-window-maximize"}`} aria-hidden="true" />
      </button>
      <button type="button" className="desktop-window-button desktop-window-close" onClick={() => run("close")} aria-label="Close app" title="Close">
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}
