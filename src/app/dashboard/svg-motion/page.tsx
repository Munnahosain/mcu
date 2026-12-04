'use client';

import React from 'react';
import MotionStudio from '@/components/MotionStudio/MotionStudio';

export default function DashboardSvgMotionPage() {
  return (
    <div className="flex w-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--card-bg)] transition-colors">
      <MotionStudio />
    </div>
  );
}
