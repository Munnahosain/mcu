import { itemId, payForDownload } from '@/lib/feature-credits';
import type { DesignElement, PatternSettings } from '../types';

/** One credit per pattern design, whichever file or size it is saved as. */
export function payForPattern(elements: DesignElement[], settings: PatternSettings, mockup?: string) {
  return payForDownload('pattern_export', [itemId('pattern-maker', elements, settings, mockup ?? '')]);
}
