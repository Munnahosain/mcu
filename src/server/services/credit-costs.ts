/**
 * Credits taken per downloaded item. Generating and previewing is free.
 * Metadata has its own monthly file quota and never uses credits.
 */
export const DEFAULT_CREDIT_COSTS = {
  three_d_generation: 1,
  grid_generation: 1,
  palette_generation: 1,
  knit_generation: 1,
  typebox_generation: 1,
  bento_generation: 1,
  ascii_generation: 1,
  trading_generation: 1,
  splitter_export: 1,
  svg_motion: 1,
  motion_generation: 1,
  background_removal: 1,
  map_studio: 1,
  pattern_export: 1,
  presentation_export: 1,
  veo_video: 1,
  prompt_export: 1,
} as const;

export type CreditCostKey = keyof typeof DEFAULT_CREDIT_COSTS;
export const CREDIT_COST_KEYS = Object.keys(DEFAULT_CREDIT_COSTS) as CreditCostKey[];
export const CREDIT_COSTS_SETTING = 'credit_costs_v2';
export const MAX_CREDIT_COST = 1_000_000;
