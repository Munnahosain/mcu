'use client';

import dynamic from 'next/dynamic';

const ShaderStudioPage = dynamic(
  () => import('@/features/shader-studio/ShaderStudioPage').then((m) => m.ShaderStudioPage),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full min-h-0 w-full flex-1 items-center justify-center bg-[var(--s-surface)] text-xs text-[var(--s-on-surface-variant)]">
        Loading Background Generator…
      </div>
    ),
  }
);

export default function BackgroundGeneratorRoutePage() {
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <ShaderStudioPage />
    </div>
  );
}
