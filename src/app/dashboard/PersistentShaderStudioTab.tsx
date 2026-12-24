"use client";

import { memo, useEffect, useState } from "react";
import dynamic from "next/dynamic";

const ShaderStudioPage = dynamic(
  () => import("@/features/shader-studio/ShaderStudioPage").then((m) => m.ShaderStudioPage),
  { ssr: false }
);

function PersistentShaderStudioTab({ active }: { active: boolean }) {
  // Keep Shader Studio mounted after the first visit so switching back is instant (0ms)
  // with zero GLSL recompilation and zero canvas/state reset.
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);

  // Preload the JS chunk while the browser is idle so even the very first click opens immediately.
  useEffect(() => {
    if (visited) return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const preload = () => {
      void import("@/features/shader-studio/ShaderStudioPage");
    };
    if (win.requestIdleCallback) {
      const id = win.requestIdleCallback(preload, { timeout: 2500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(preload, 1200);
    return () => window.clearTimeout(timer);
  }, [visited]);

  if (!visited && !active) return null;

  return (
    <div className={active ? "flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden" : "hidden"}>
      <ShaderStudioPage active={active} />
    </div>
  );
}

// The shell re-renders on every hover and route change; a hidden studio must not re-render with it.
export default memo(PersistentShaderStudioTab);
