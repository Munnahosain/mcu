"use client";

import { memo, useState } from "react";
import dynamic from "next/dynamic";

const BentoBuilder = dynamic(
  () => import("@/components/dashboard/BentoBuilder"),
  { ssr: false }
);

function PersistentBentoTab({ active }: { active: boolean }) {
  // Keep the studio mounted after the first visit so switching back is instant and state survives.
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  if (!visited && !active) return null;

  return (
    <div className={active ? "h-full min-h-0 w-full" : "hidden"}>
      <BentoBuilder active={active} />
    </div>
  );
}

// The shell re-renders on every hover and route change; a hidden studio must not re-render with it.
export default memo(PersistentBentoTab);
