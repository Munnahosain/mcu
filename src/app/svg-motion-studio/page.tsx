import { Metadata } from 'next';
import MotionStudio from '@/components/MotionStudio/MotionStudio';
import FeaturePageGate from '@/components/dashboard/FeaturePageGate';

export const metadata: Metadata = {
  title: 'MCUSTOCK Motion Studio | AI Motion Design & Animation',
  description:
    'Create, preview and export branded motion scenes in MCUSTOCK Motion Studio.',
  keywords: [
    'SVG animation',
    'SVG editor',
    'keyframe animation',
    'motion graphics',
    'after effects svg',
    'vector animation',
    'lottie alternative',
    'web animation',
    'MCUSTOCK',
  ],
};

export default function SvgMotionStudioPage() {
  return (
    <main className="fixed inset-0 overflow-hidden bg-[var(--main-bg)] text-foreground" style={{ padding: 0 }}>
      <FeaturePageGate feature="Motion Studio" keys={["svg_motion"]}>
        <MotionStudio />
      </FeaturePageGate>
    </main>
  );
}
