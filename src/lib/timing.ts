/** Monotonic client clock for event-driven duration measurements. */
export function monotonicNow(): number {
  return globalThis.performance?.now?.() ?? Date.now();
}
