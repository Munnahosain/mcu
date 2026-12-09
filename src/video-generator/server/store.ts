import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  ActivityLog,
  CreditTransaction,
  FolderRecord,
  GenerationJob,
  PlanId,
  ProviderSlug,
  SubscriptionPlan,
  SystemConfig,
  UserPublic,
  VideoRecord,
} from '../src/types/studio.ts';
import type { EncryptedPayload } from './crypto.ts';
import { decryptSecret, encryptSecret, hashPassword, maskApiKey } from './crypto.ts';

export const DATA_DIR = path.resolve(process.cwd(), '.data');
export const VIDEOS_DIR = path.resolve(DATA_DIR, 'videos');
const STORE_PATH = path.resolve(DATA_DIR, 'studio-store.json');

export interface StoredUser extends UserPublic {
  passwordHash: string;
  salt: string;
}

export interface StoredApiKeySlot {
  id: string;
  label: string;
  keyHint: string;
  encryptedApiKey: EncryptedPayload;
  cooldownUntil: number | null;
  usageCount: number;
  lastError: string | null;
  createdAt: string;
}

export interface StoredProvider {
  slug: ProviderSlug;
  enabled: boolean;
  isDefault: boolean;
  encryptedApiKey: EncryptedPayload | null;
  keyHint: string | null;
  apiKeys?: StoredApiKeySlot[];
  baseUrl: string;
  defaultModel: string;
  rateLimitPerMin: number;
  usageCount: number;
  errorCount: number;
  lastTestedAt: string | null;
  lastTestResult: 'success' | 'error' | null;
  lastError: string | null;
}

export interface StoredVideo extends VideoRecord {
  fileName: string;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  expiresAt: number;
  createdAt: string;
}

export interface StudioDatabase {
  users: StoredUser[];
  sessions: StoredSession[];
  providers: StoredProvider[];
  jobs: GenerationJob[];
  videos: StoredVideo[];
  folders: FolderRecord[];
  plans: SubscriptionPlan[];
  creditTransactions: CreditTransaction[];
  activityLogs: ActivityLog[];
  systemConfig: SystemConfig;
}

const CODE_ENGINE_SLUGS: ProviderSlug[] = ['gemini_code', 'openrouter_free', 'openai_code'];

const ACTIVE_PROVIDER_SLUGS: ProviderSlug[] = [
  ...CODE_ENGINE_SLUGS,
  'fal',
  'runway',
];

const DEFAULT_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'For Code-to-Video animations, vector reveals, and short clips',
    monthlyPriceUsd: 0,
    monthlyCredits: 100,
    maxResolution: '1080p',
    priorityQueue: false,
    maxBatchSize: 2,
    allowedProviders: [...ACTIVE_PROVIDER_SLUGS],
  },
  {
    id: 'creator',
    name: 'Creator',
    tagline: 'For solo filmmakers, stock contributors, and motion designers',
    monthlyPriceUsd: 29,
    monthlyCredits: 400,
    maxResolution: '4k',
    priorityQueue: false,
    maxBatchSize: 4,
    allowedProviders: [...ACTIVE_PROVIDER_SLUGS],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'For production studios and multi-ratio campaigns',
    monthlyPriceUsd: 79,
    monthlyCredits: 1200,
    maxResolution: '4k',
    priorityQueue: true,
    maxBatchSize: 6,
    allowedProviders: [...ACTIVE_PROVIDER_SLUGS],
  },
  {
    id: 'studio',
    name: 'Studio',
    tagline: 'For agencies with high-volume batch orchestration',
    monthlyPriceUsd: 199,
    monthlyCredits: 3500,
    maxResolution: '4k',
    priorityQueue: true,
    maxBatchSize: 12,
    allowedProviders: [...ACTIVE_PROVIDER_SLUGS],
  },
];

const DEFAULT_PROVIDERS: StoredProvider[] = [
  {
    slug: 'gemini_code',
    enabled: true,
    isDefault: true,
    encryptedApiKey: null,
    keyHint: null,
    baseUrl: 'https://generativelanguage.googleapis.com',
    defaultModel: 'gemini-4-hydrogen',
    rateLimitPerMin: 30,
    usageCount: 0,
    errorCount: 0,
    lastTestedAt: null,
    lastTestResult: null,
    lastError: null,
  },
  {
    slug: 'openrouter_free',
    enabled: false,
    isDefault: false,
    encryptedApiKey: null,
    keyHint: null,
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
    rateLimitPerMin: 20,
    usageCount: 0,
    errorCount: 0,
    lastTestedAt: null,
    lastTestResult: null,
    lastError: null,
  },
  {
    slug: 'openai_code',
    enabled: false,
    isDefault: false,
    encryptedApiKey: null,
    keyHint: null,
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    rateLimitPerMin: 20,
    usageCount: 0,
    errorCount: 0,
    lastTestedAt: null,
    lastTestResult: null,
    lastError: null,
  },
  {
    slug: 'fal',
    enabled: false,
    isDefault: false,
    encryptedApiKey: null,
    keyHint: null,
    baseUrl: 'https://queue.fal.run',
    defaultModel: 'fal-ai/kling-video/v1.6/pro/text-to-video',
    rateLimitPerMin: 30,
    usageCount: 0,
    errorCount: 0,
    lastTestedAt: null,
    lastTestResult: null,
    lastError: null,
  },
  {
    slug: 'runway',
    enabled: false,
    isDefault: false,
    encryptedApiKey: null,
    keyHint: null,
    baseUrl: 'https://api.dev.runwayml.com/v1',
    defaultModel: 'gen4.5',
    rateLimitPerMin: 20,
    usageCount: 0,
    errorCount: 0,
    lastTestedAt: null,
    lastTestResult: null,
    lastError: null,
  },
];

const DEFAULT_CONFIG: SystemConfig = {
  maxConcurrentJobs: 3,
  jobTimeoutMs: 360000,
  maxRetries: 2,
  defaultProviderSlug: 'gemini_code',
  allowPublicSignup: true,
  storageQuotaMb: 2048,
  autoFailover: true,
};

function createInitialDb(): StudioDatabase {
  return {
    users: [],
    sessions: [],
    providers: structuredClone(DEFAULT_PROVIDERS),
    jobs: [],
    videos: [],
    folders: [],
    plans: structuredClone(DEFAULT_PLANS),
    creditTransactions: [],
    activityLogs: [],
    systemConfig: { ...DEFAULT_CONFIG },
  };
}

class StudioStore {
  private db: StudioDatabase;

  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(VIDEOS_DIR, { recursive: true });
    this.db = this.load();
    this.reconcileDefaults();
  }

  private load(): StudioDatabase {
    if (!fs.existsSync(STORE_PATH)) {
      const initial = createInitialDb();
      this.persist(initial);
      return initial;
    }
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StudioDatabase>;
      const initial = createInitialDb();
      return {
        users: Array.isArray(parsed.users) ? parsed.users : initial.users,
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : initial.sessions,
        providers: Array.isArray(parsed.providers) ? parsed.providers : initial.providers,
        jobs: Array.isArray(parsed.jobs) ? parsed.jobs : initial.jobs,
        videos: Array.isArray(parsed.videos) ? parsed.videos : initial.videos,
        folders: Array.isArray(parsed.folders) ? parsed.folders : initial.folders,
        plans: Array.isArray(parsed.plans) && parsed.plans.length > 0 ? parsed.plans : initial.plans,
        creditTransactions: Array.isArray(parsed.creditTransactions) ? parsed.creditTransactions : initial.creditTransactions,
        activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : initial.activityLogs,
        systemConfig: parsed.systemConfig ? { ...DEFAULT_CONFIG, ...parsed.systemConfig } : initial.systemConfig,
      };
    } catch {
      const initial = createInitialDb();
      this.persist(initial);
      return initial;
    }
  }

  private reconcileDefaults(): void {
    let changed = false;
    const validSlugs = new Set(DEFAULT_PROVIDERS.map((d) => d.slug));
    const pruned = this.db.providers.filter((p) => validSlugs.has(p.slug));
    if (pruned.length !== this.db.providers.length) {
      this.db.providers = pruned;
      changed = true;
    }
    for (const def of DEFAULT_PROVIDERS) {
      if (!this.db.providers.some((p) => p.slug === def.slug)) {
        this.db.providers.push(structuredClone(def));
        changed = true;
      }
    }
    // Keep providers in DEFAULT_PROVIDERS order so Code-to-Video appears first
    const order = new Map(DEFAULT_PROVIDERS.map((d, idx) => [d.slug, idx]));
    const sorted = [...this.db.providers].sort(
      (a, b) => (order.get(a.slug) ?? 999) - (order.get(b.slug) ?? 999)
    );
    if (sorted.some((p, idx) => p.slug !== this.db.providers[idx]?.slug)) {
      this.db.providers = sorted;
      changed = true;
    }
    // Ensure plans only reference active curated providers
    for (const plan of this.db.plans) {
      const nextAllowed = ACTIVE_PROVIDER_SLUGS.filter((slug) =>
        plan.allowedProviders.includes(slug) || CODE_ENGINE_SLUGS.includes(slug) || slug === 'fal' || slug === 'runway'
      );
      if (
        nextAllowed.length !== plan.allowedProviders.length ||
        nextAllowed.some((s, i) => plan.allowedProviders[i] !== s)
      ) {
        plan.allowedProviders = [...ACTIVE_PROVIDER_SLUGS];
        changed = true;
      }
    }
    // Ensure defaultProviderSlug points to an enabled/ready provider
    const currentDefault = this.db.providers.find(
      (p) => p.slug === this.db.systemConfig.defaultProviderSlug
    );
    const anyEnabled = this.db.providers.some((p) => p.enabled);
    if (
      !currentDefault ||
      !anyEnabled ||
      (!currentDefault.enabled && !currentDefault.encryptedApiKey)
    ) {
      for (const p of this.db.providers) {
        p.isDefault = p.slug === 'gemini_code';
        if (p.slug === 'gemini_code') p.enabled = true;
      }
      this.db.systemConfig.defaultProviderSlug = 'gemini_code';
      changed = true;
    }
    // Migrate legacy single encryptedApiKey into multi-slot apiKeys[]
    for (const p of this.db.providers) {
      if (!Array.isArray(p.apiKeys)) {
        p.apiKeys = [];
        changed = true;
      }
      if (p.encryptedApiKey && p.apiKeys.length === 0) {
        p.apiKeys.push({
          id: `key_${crypto.randomBytes(5).toString('hex')}`,
          label: 'Key 1',
          keyHint: p.keyHint || '***',
          encryptedApiKey: p.encryptedApiKey,
          cooldownUntil: null,
          usageCount: p.usageCount || 0,
          lastError: null,
          createdAt: new Date().toISOString(),
        });
        changed = true;
      }
    }
    if (typeof this.db.systemConfig.autoFailover !== 'boolean') {
      this.db.systemConfig.autoFailover = true;
      changed = true;
    }
    // Clean up expired sessions
    const now = Date.now();
    const activeSessions = this.db.sessions.filter((s) => s.expiresAt > now);
    if (activeSessions.length !== this.db.sessions.length) {
      this.db.sessions = activeSessions;
      changed = true;
    }
    if (changed) {
      this.save();
    }
  }

  private persist(target: StudioDatabase): void {
    const tmp = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(target, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, STORE_PATH);
  }

  save(): void {
    this.persist(this.db);
  }

  get state(): StudioDatabase {
    return this.db;
  }

  hasAdminUser(): boolean {
    return this.db.users.some((u) => u.role === 'admin');
  }

  getOrCreateWorkspaceUser(): StoredUser {
    const existing =
      this.db.users.find((u) => u.role === 'admin' && u.status === 'active') ||
      this.db.users.find((u) => u.status === 'active');
    if (existing) {
      if (existing.id === 'usr_studio_default' && existing.credits < 200) {
        existing.credits = 10000;
        this.save();
      }
      return existing;
    }
    const now = new Date().toISOString();
    const workspaceUser: StoredUser = {
      id: 'usr_studio_default',
      email: 'studio@mcu.local',
      name: 'MCU Studio',
      role: 'admin',
      planId: 'studio',
      credits: 10000,
      status: 'active',
      passwordHash: '',
      salt: '',
      createdAt: now,
    };
    this.db.users.push(workspaceUser);
    this.db.folders.push({
      id: `fld_${crypto.randomBytes(6).toString('hex')}`,
      userId: workspaceUser.id,
      name: 'General',
      createdAt: now,
    });
    this.save();
    return workspaceUser;
  }

  createUser(params: {
    email: string;
    name: string;
    password: string;
    role: 'admin' | 'creator';
    planId?: PlanId;
  }): StoredUser {
    const email = params.email.trim().toLowerCase();
    if (this.db.users.some((u) => u.email === email)) {
      throw new Error('An account with this email already exists.');
    }
    const planId: PlanId = params.planId ?? (params.role === 'admin' ? 'studio' : 'free');
    const plan = this.db.plans.find((p) => p.id === planId) ?? this.db.plans[0];
    const { salt, hash } = hashPassword(params.password);
    const now = new Date().toISOString();
    const user: StoredUser = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      email,
      name: params.name.trim(),
      role: params.role,
      planId,
      credits: plan.monthlyCredits,
      status: 'active',
      passwordHash: hash,
      salt,
      createdAt: now,
    };
    this.db.users.push(user);
    this.db.folders.push({
      id: `fld_${crypto.randomBytes(6).toString('hex')}`,
      userId: user.id,
      name: 'General',
      createdAt: now,
    });
    this.db.creditTransactions.unshift({
      id: `tx_${crypto.randomBytes(8).toString('hex')}`,
      userId: user.id,
      amount: plan.monthlyCredits,
      balanceAfter: plan.monthlyCredits,
      type: 'grant',
      reason: `Initial ${plan.name} plan allocation`,
      jobId: null,
      createdAt: now,
    });
    this.save();
    return user;
  }

  toPublicUser(user: StoredUser): UserPublic {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      planId: user.planId,
      credits: user.credits,
      status: user.status,
      createdAt: user.createdAt,
    };
  }

  logActivity(entry: Omit<ActivityLog, 'id' | 'createdAt'>): void {
    this.db.activityLogs.unshift({
      ...entry,
      id: `log_${crypto.randomBytes(6).toString('hex')}`,
      createdAt: new Date().toISOString(),
    });
    if (this.db.activityLogs.length > 500) {
      this.db.activityLogs.length = 500;
    }
    this.save();
  }

  adjustCredits(params: {
    userId: string;
    amount: number;
    type: CreditTransaction['type'];
    reason: string;
    jobId?: string | null;
  }): number {
    const user = this.db.users.find((u) => u.id === params.userId);
    if (!user) throw new Error('User not found.');
    const nextBalance = user.credits + params.amount;
    if (nextBalance < 0) {
      throw new Error('Insufficient credits for this operation.');
    }
    user.credits = nextBalance;
    this.db.creditTransactions.unshift({
      id: `tx_${crypto.randomBytes(8).toString('hex')}`,
      userId: user.id,
      amount: params.amount,
      balanceAfter: nextBalance,
      type: params.type,
      reason: params.reason,
      jobId: params.jobId ?? null,
      createdAt: new Date().toISOString(),
    });
    if (this.db.creditTransactions.length > 1000) {
      this.db.creditTransactions.length = 1000;
    }
    this.save();
    return nextBalance;
  }

  private envKeyState: { cooldownUntil: number | null; usageCount: number; lastError: string | null } = {
    cooldownUntil: null,
    usageCount: 0,
    lastError: null,
  };

  setProviderApiKey(slug: ProviderSlug, apiKey: string, label?: string): void {
    const provider = this.db.providers.find((p) => p.slug === slug);
    if (!provider) throw new Error('Provider not found.');
    const trimmed = apiKey.trim();
    if (!Array.isArray(provider.apiKeys)) provider.apiKeys = [];

    // Drop dead slots (encrypted with a vault key that no longer exists) so they stop blocking the provider
    provider.apiKeys = provider.apiKeys.filter((slot) => decryptSecret(slot.encryptedApiKey) !== null);
    if (provider.encryptedApiKey && decryptSecret(provider.encryptedApiKey) === null) {
      provider.encryptedApiKey = null;
    }

    // Avoid duplicating the exact same key; refresh it if already stored
    for (const slot of provider.apiKeys) {
      const existingRaw = decryptSecret(slot.encryptedApiKey);
      if (existingRaw && existingRaw === trimmed) {
        slot.cooldownUntil = null;
        slot.lastError = null;
        if (label?.trim()) slot.label = label.trim().slice(0, 40);
        provider.encryptedApiKey = slot.encryptedApiKey;
        provider.keyHint = slot.keyHint;
        provider.enabled = true;
        provider.lastError = null;
        this.save();
        return;
      }
    }

    const encrypted = encryptSecret(trimmed);
    const hint = maskApiKey(trimmed);
    const slot: StoredApiKeySlot = {
      id: `key_${crypto.randomBytes(5).toString('hex')}`,
      label: label?.trim().slice(0, 40) || `Key ${provider.apiKeys.length + 1}`,
      keyHint: hint,
      encryptedApiKey: encrypted,
      cooldownUntil: null,
      usageCount: 0,
      lastError: null,
      createdAt: new Date().toISOString(),
    };
    provider.apiKeys.push(slot);
    provider.encryptedApiKey = encrypted;
    provider.keyHint = hint;
    provider.enabled = true;
    provider.lastError = null;
    this.save();
  }

  removeProviderApiKeySlot(slug: ProviderSlug, keyId: string): void {
    const provider = this.db.providers.find((p) => p.slug === slug);
    if (!provider) throw new Error('Provider not found.');
    provider.apiKeys = (provider.apiKeys || []).filter((k) => k.id !== keyId);
    if (provider.apiKeys.length > 0) {
      provider.encryptedApiKey = provider.apiKeys[0].encryptedApiKey;
      provider.keyHint = provider.apiKeys[0].keyHint;
    } else {
      provider.encryptedApiKey = null;
      provider.keyHint = null;
      const envReady =
        slug === 'gemini_code' &&
        Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
      if (!envReady) {
        provider.enabled = false;
      }
      provider.lastTestResult = null;
      provider.lastTestedAt = null;
      provider.lastError = null;
    }
    this.save();
  }

  removeProviderApiKey(slug: ProviderSlug): void {
    const provider = this.db.providers.find((p) => p.slug === slug);
    if (!provider) throw new Error('Provider not found.');
    provider.apiKeys = [];
    provider.encryptedApiKey = null;
    provider.keyHint = null;
    const envReady =
      slug === 'gemini_code' &&
      Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    if (!envReady) {
      provider.enabled = false;
    }
    provider.lastTestResult = null;
    provider.lastTestedAt = null;
    provider.lastError = null;
    this.save();
  }

  getProviderApiKey(slug: ProviderSlug): { key: string | null; needsReentry: boolean } {
    const candidates = this.getCandidateKeysForProvider(slug, { includeCooldown: true });
    if (candidates.length > 0) {
      return { key: candidates[0].key, needsReentry: false };
    }
    const provider = this.db.providers.find((p) => p.slug === slug);
    if (provider && ((provider.apiKeys && provider.apiKeys.length > 0) || provider.encryptedApiKey)) {
      return { key: null, needsReentry: true };
    }
    return { key: null, needsReentry: false };
  }

  getCandidateKeysForProvider(
    slug: ProviderSlug,
    opts?: { includeCooldown?: boolean }
  ): Array<{
    keyId: string;
    label: string;
    key: string;
    cooldownUntil: number | null;
    usageCount: number;
  }> {
    const provider = this.db.providers.find((p) => p.slug === slug);
    const now = Date.now();
    const list: Array<{
      keyId: string;
      label: string;
      key: string;
      cooldownUntil: number | null;
      usageCount: number;
    }> = [];

    if (slug === 'gemini_code') {
      const envKey = process.env.GEMINI_API_KEY?.trim();
      if (envKey && envKey !== 'MY_GEMINI_API_KEY') {
        const cd =
          this.envKeyState.cooldownUntil && this.envKeyState.cooldownUntil > now
            ? this.envKeyState.cooldownUntil
            : null;
        if (cd === null && this.envKeyState.cooldownUntil) {
          this.envKeyState.cooldownUntil = null;
        }
        list.push({
          keyId: 'env_gemini',
          label: 'Server GEMINI_API_KEY',
          key: envKey,
          cooldownUntil: cd,
          usageCount: this.envKeyState.usageCount,
        });
      }
    }

    if (provider) {
      const slots = Array.isArray(provider.apiKeys) ? provider.apiKeys : [];
      for (const slot of slots) {
        const decrypted = decryptSecret(slot.encryptedApiKey);
        if (!decrypted) continue;
        const cd = slot.cooldownUntil && slot.cooldownUntil > now ? slot.cooldownUntil : null;
        if (cd === null && slot.cooldownUntil) {
          slot.cooldownUntil = null;
        }
        list.push({
          keyId: slot.id,
          label: slot.label,
          key: decrypted,
          cooldownUntil: cd,
          usageCount: slot.usageCount || 0,
        });
      }
      if (slots.length === 0 && provider.encryptedApiKey) {
        const decrypted = decryptSecret(provider.encryptedApiKey);
        if (decrypted) {
          list.push({
            keyId: 'legacy_primary',
            label: 'Key 1',
            key: decrypted,
            cooldownUntil: null,
            usageCount: provider.usageCount || 0,
          });
        }
      }
    }

    const healthy = list.filter((k) => k.cooldownUntil === null);
    if (opts?.includeCooldown) {
      const cooled = list
        .filter((k) => k.cooldownUntil !== null)
        .sort((a, b) => (a.cooldownUntil || 0) - (b.cooldownUntil || 0));
      return [...healthy, ...cooled];
    }
    return healthy;
  }

  getEnvKeySlotSummary(): { cooldownUntil: number | null; usageCount: number; lastError: string | null } {
    const now = Date.now();
    if (this.envKeyState.cooldownUntil && this.envKeyState.cooldownUntil <= now) {
      this.envKeyState.cooldownUntil = null;
    }
    return { ...this.envKeyState };
  }

  markKeyCooldown(slug: ProviderSlug, keyId: string, cooldownMs: number, reason: string): void {
    const until = Date.now() + cooldownMs;
    const provider = this.db.providers.find((p) => p.slug === slug);
    if (keyId === 'env_gemini') {
      this.envKeyState.cooldownUntil = until;
      this.envKeyState.lastError = reason.slice(0, 220);
    } else if (provider?.apiKeys) {
      const slot = provider.apiKeys.find((k) => k.id === keyId);
      if (slot) {
        slot.cooldownUntil = until;
        slot.lastError = reason.slice(0, 220);
      }
    }
    if (provider) {
      provider.errorCount += 1;
      provider.lastError = reason.slice(0, 220);
    }
    this.save();
  }

  markKeySuccess(slug: ProviderSlug, keyId: string): void {
    const provider = this.db.providers.find((p) => p.slug === slug);
    if (keyId === 'env_gemini') {
      this.envKeyState.cooldownUntil = null;
      this.envKeyState.lastError = null;
      this.envKeyState.usageCount += 1;
    } else if (provider?.apiKeys) {
      const slot = provider.apiKeys.find((k) => k.id === keyId);
      if (slot) {
        slot.cooldownUntil = null;
        slot.lastError = null;
        slot.usageCount = (slot.usageCount || 0) + 1;
      }
    }
    if (provider) {
      provider.lastError = null;
    }
    this.save();
  }

  resolveSafeVideoPath(fileName: string): string {
    const cleanName = path.basename(fileName);
    const resolved = path.resolve(VIDEOS_DIR, cleanName);
    if (!resolved.startsWith(VIDEOS_DIR + path.sep)) {
      throw new Error('Invalid video file path.');
    }
    return resolved;
  }

  getStorageUsageBytes(): number {
    return this.db.videos.reduce((sum, v) => sum + (v.sizeBytes || 0), 0);
  }
}

export const store = new StudioStore();
