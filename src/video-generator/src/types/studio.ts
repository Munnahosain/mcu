export type ProviderSlug =
  | 'gemini_code'
  | 'openrouter_free'
  | 'openai_code'
  | 'fal'
  | 'runway';

export type GenerationMode =
  | 'text_to_video'
  | 'image_to_video'
  | 'first_frame'
  | 'start_end_frames'
  | 'reference_images';

export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:3';
export type VideoResolution = '480p' | '540p' | '720p' | '1080p' | '4k';

export type JobStatus =
  | 'queued'
  | 'submitting'
  | 'processing'
  | 'downloading'
  | 'completed'
  | 'failed';

export type ApiAvailabilityStatus =
  | 'free_built_in'
  | 'free_tier_api'
  | 'verified_rest'
  | 'requires_paid_gemini'
  | 'partner_gateway'
  | 'tier_gated';

export interface ModelCapabilities {
  id: string;
  label: string;
  description: string;
  creditCost: number;
  supportedModes: GenerationMode[];
  durationsSec: number[];
  aspectRatios: AspectRatio[];
  resolutions: VideoResolution[];
  fpsOptions: number[];
  supportsCameraMovement: boolean;
  supportsMotionIntensity: boolean;
  supportsVisualStyle: boolean;
  supportsPromptStrength: boolean;
  supportsSeed: boolean;
  supportsNegativePrompt: boolean;
  supportsLoop: boolean;
  maxReferenceImages: number;
}

export interface ApiKeySlotSummary {
  id: string;
  label: string;
  keyHint: string;
  active: boolean;
  cooldownUntil: number | null;
  usageCount: number;
  lastError: string | null;
}

export interface ProviderSummary {
  slug: ProviderSlug;
  name: string;
  description: string;
  docsUrl: string;
  authScheme: string;
  apiStatus: ApiAvailabilityStatus;
  apiStatusNote: string;
  enabled: boolean;
  isDefault: boolean;
  hasApiKey: boolean;
  keyHint: string | null;
  keyNeedsReentry: boolean;
  keySlots: ApiKeySlotSummary[];
  baseUrl: string;
  defaultModel: string;
  rateLimitPerMin: number;
  usageCount: number;
  errorCount: number;
  lastTestedAt: string | null;
  lastTestResult: 'success' | 'error' | null;
  lastError: string | null;
  models: ModelCapabilities[];
  isCodeEngine?: boolean;
  usesBuiltInEnvKey?: boolean;
}

export interface GenerationSettings {
  durationSec: number;
  aspectRatio: AspectRatio;
  resolution: VideoResolution;
  fps?: number;
  cameraMovement?: string;
  motionIntensity?: 'low' | 'medium' | 'high';
  visualStyle?: string;
  promptStrength?: number;
  seed?: number | null;
  loop?: boolean;
}

export interface GenerationJob {
  id: string;
  batchId: string | null;
  userId: string;
  mode: GenerationMode;
  providerSlug: ProviderSlug;
  modelId: string;
  prompt: string;
  negativePrompt: string;
  settings: GenerationSettings;
  status: JobStatus;
  providerJobId: string | null;
  providerStatusRaw: string | null;
  providerProgress: number | null;
  attempts: number;
  maxAttempts: number;
  error: string | null;
  creditsCharged: number;
  videoId: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface StockMetadata {
  title: string;
  description: string;
  keywords: string[];
  category: string;
  generatedAt: string;
  embeddedInMp4: boolean;
  embeddedAt?: string;
}

export interface VideoRecord {
  id: string;
  userId: string;
  jobId: string;
  title: string;
  folder: string;
  providerSlug: ProviderSlug;
  modelId: string;
  mode: GenerationMode;
  prompt: string;
  negativePrompt: string;
  settings: GenerationSettings;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  aspectRatio: AspectRatio;
  resolution: VideoResolution;
  stockMetadata?: StockMetadata;
  streamUrl?: string;
  downloadUrl?: string;
  createdAt: string;
}

export interface FolderRecord {
  id: string;
  userId: string;
  name: string;
  createdAt: string;
}

export type PlanId = 'free' | 'creator' | 'pro' | 'studio';

export interface SubscriptionPlan {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyPriceUsd: number;
  monthlyCredits: number;
  maxResolution: VideoResolution;
  priorityQueue: boolean;
  maxBatchSize: number;
  allowedProviders: ProviderSlug[];
}

export interface UserPublic {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'creator';
  planId: PlanId;
  credits: number;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface CreditTransaction {
  id: string;
  userId: string;
  amount: number;
  balanceAfter: number;
  type: 'grant' | 'debit' | 'refund' | 'plan_reset' | 'admin_adjust';
  reason: string;
  jobId: string | null;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  userId: string | null;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  level: 'info' | 'warn' | 'error';
  createdAt: string;
}

export interface SystemConfig {
  maxConcurrentJobs: number;
  jobTimeoutMs: number;
  maxRetries: number;
  defaultProviderSlug: ProviderSlug;
  allowPublicSignup: boolean;
  storageQuotaMb: number;
  autoFailover?: boolean;
}

export interface PromptAssistantResult {
  enhancedPrompt?: string;
  rewrittenPrompt?: string;
  variations?: Array<{
    title: string;
    prompt: string;
    focus: string;
  }>;
  negativePrompt?: string;
  suggestions?: {
    cameraMovement: string;
    motionIntensity: 'low' | 'medium' | 'high';
    visualStyle: string;
    recommendedAspectRatio: AspectRatio;
    rationale: string;
  };
}

// ---------------- CODE-TO-VIDEO 6-STEP ENGINE TYPES ----------------

export type EffectTemplateId =
  | 'sketch_reveal'
  | 'draw_on'
  | 'liquid_fill'
  | 'glitch_in'
  | 'kinetic_shatter'
  | 'neon_pulse'
  | 'extrude_orbit'
  | 'particles_coalesce'
  | 'chromatic_split'
  | 'volumetric_backdrop'
  | 'fade_in'
  | 'free_form';

export type BackdropArchetype =
  | 'volumetric_nebula'
  | 'liquid_chrome'
  | 'ocean_caustics'
  | 'architectural_monoliths'
  | 'silk_waves'
  | 'bokeh_particles'
  | 'geometric_prism'
  | 'aurora_mesh'
  | 'harmonic_ribbons'
  | 'smoke_plumes';

export interface VectorShape {
  id: string;
  tag: 'path' | 'circle' | 'rect' | 'ellipse' | 'polygon' | 'polyline' | 'line' | 'text';
  d: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  approxLength: number;
  cx: number;
  cy: number;
  bbox: { x: number; y: number; width: number; height: number };
  textContent?: string;
  fontSize?: number;
  /** Combined SVG transform as matrix(a b c d e f); the path data itself is left untouched. */
  transform?: string;
  fillRule?: 'nonzero' | 'evenodd';
}

export interface AssetSummary {
  sourceType: 'svg' | 'png' | 'jpg' | 'pdf' | 'ai';
  fileName: string;
  shapeCount: number;
  pathCount: number;
  colors: string[];
  gradients: string[];
  hasText: boolean;
  viewBox: { x: number; y: number; width: number; height: number };
  totalPathLength: number;
  complexity: 'simple' | 'medium' | 'detailed';
}

export interface AnalyzedAsset {
  summary: AssetSummary;
  shapes: VectorShape[];
  normalizedSvg: string;
  referencePngDataUri?: string;
}

export interface ProceduralParams {
  effect: EffectTemplateId;
  durationSec: number;
  strokeWidth: number;
  hatchGap: number;
  hatchAngleDeg: number;
  fillAngleDeg: number;
  staggerRatio: number;
  drawPhaseRatio: number;
  glowIntensity: number;
  particleDensity: number;
  motionCurve: 'easeInOutCubic' | 'easeOutExpo' | 'springSoft' | 'linearLoop';
  cameraDrift: 'none' | 'slow_push' | 'gentle_orbit' | 'parallax_float' | 'micro_drift';
  backgroundStyle: {
    mode: 'dark_studio' | 'light_clean' | 'gradient_depth' | 'volumetric_mesh';
    bgPrimary: string;
    bgSecondary: string;
    accentColor: string;
    secondaryColor: string;
    grainAmount: number;
  };
  palette: [string, string, string, string, string];
  backdropArchetype: BackdropArchetype;
  /** 'ai' when the planner answered, 'prompt-fallback' when a local prompt-based plan was used. */
  planSource?: 'ai' | 'ai-code' | 'prompt-fallback';
  planNote?: string;
  variationSeed: number;
  variationMutation: {
    hueShiftDeg: number;
    angleOffsetDeg: number;
    phaseOffset: number;
    scaleJitter: number;
    frequencyScale: number;
  };
  freeFormCanvasCode?: string;
  /** AI-written scene program (code mode). Runs per frame; replaces the built-in templates. */
  sceneCode?: string;
}

export interface ProceduralPlanResponse {
  jobId: string;
  effect: EffectTemplateId;
  rationale: string;
  params: ProceduralParams;
  modelUsed: string;
  providerUsed: ProviderSlug;
  failoverNote?: string;
}

export interface ProceduralVerifyResponse {
  passed: boolean;
  issues: string[];
  score: number;
  usedFallback: boolean;
  iteration: number;
  adjustedParams: ProceduralParams;
  summary: string;
}
