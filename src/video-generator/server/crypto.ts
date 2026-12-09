import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface EncryptedPayload {
  iv: string;
  authTag: string;
  ciphertext: string;
}

/**
 * When VAULT_ENCRYPTION_KEY / SESSION_SECRET are not set in the environment we used to generate a
 * random secret on every server start. Keys saved in .data/studio-store.json were then encrypted with
 * a secret that no longer existed after a restart ("Saved API key cannot be decrypted").
 * Now the generated secret is persisted next to the store (.data/.secrets/, mode 0600) and reused.
 */
const SECRETS_DIR = path.resolve(process.cwd(), '.data', '.secrets');

function loadOrCreatePersistentSecret(fileName: string): Buffer {
  const file = path.join(SECRETS_DIR, fileName);
  try {
    if (fs.existsSync(file)) {
      const existing = Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'hex');
      if (existing.length === 32) return existing;
    }
  } catch {
    /* fall through and create */
  }
  const fresh = crypto.randomBytes(32);
  try {
    fs.mkdirSync(SECRETS_DIR, { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, fresh.toString('hex'), { encoding: 'utf8', mode: 0o600 });
  } catch (err) {
    console.warn(`[crypto] Could not persist ${fileName}; set VAULT_ENCRYPTION_KEY in .env instead.`, err);
  }
  return fresh;
}

let cachedVaultFallback: Buffer | null = null;
let cachedSessionFallback: Buffer | null = null;

function cleanEnvSecret(raw: string | undefined): string {
  const trimmed = (raw || '').trim().replace(/^["']|["']$/g, '').trim();
  if (
    !trimmed ||
    trimmed.startsWith('MY_') ||
    trimmed.startsWith('YOUR_') ||
    trimmed.startsWith('ENTER_') ||
    trimmed === 'VAULT_ENCRYPTION_KEY' ||
    trimmed === 'SESSION_SECRET' ||
    trimmed === 'null' ||
    trimmed === 'undefined'
  ) {
    return '';
  }
  return trimmed;
}

function getVaultKey(): Buffer {
  const envSecret = cleanEnvSecret(process.env.VAULT_ENCRYPTION_KEY);
  if (envSecret.length >= 16) {
    return crypto.scryptSync(envSecret, 'kinoforge-vault-v1', 32);
  }
  if (!cachedVaultFallback) cachedVaultFallback = loadOrCreatePersistentSecret('vault.key');
  return cachedVaultFallback;
}

function getSessionSecret(): Buffer {
  const envSecret = cleanEnvSecret(process.env.SESSION_SECRET);
  if (envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  if (!cachedSessionFallback) cachedSessionFallback = loadOrCreatePersistentSecret('session.key');
  return cachedSessionFallback;
}

export function isPersistentVaultKeyConfigured(): boolean {
  return cleanEnvSecret(process.env.VAULT_ENCRYPTION_KEY).length >= 16;
}

export function encryptSecret(plaintext: string): EncryptedPayload {
  const key = getVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

export function decryptSecret(payload: EncryptedPayload): string | null {
  try {
    const key = getVaultKey();
    const iv = Buffer.from(payload.iv, 'base64');
    const authTag = Buffer.from(payload.authTag, 'base64');
    const ciphertext = Buffer.from(payload.ciphertext, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 8) {
    return '••••' + trimmed.slice(-2);
  }
  const prefix = trimmed.slice(0, 4);
  const suffix = trimmed.slice(-4);
  return `${prefix}••••${suffix}`;
}

export function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64);
  return { salt, hash: derived.toString('hex') };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  if (!password || !salt || !storedHash) {
    return false;
  }
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(storedHash, 'hex');
    if (derived.length !== storedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return crypto.createHmac('sha256', getSessionSecret()).update(token).digest('hex');
}

export function signMediaAccess(videoId: string, userId: string, ttlSeconds = 600): { exp: number; sig: string } {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${videoId}:${userId}:${exp}`;
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return { exp, sig };
}

export function verifyMediaAccess(videoId: string, userId: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const payload = `${videoId}:${userId}:${exp}`;
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const PRIVATE_IP_PATTERNS = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^169\.254\./,
  /^0\./,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
];

export function validateExternalHttpsUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS external media URLs are permitted.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Private or loopback hosts are blocked.');
  }
  for (const pattern of PRIVATE_IP_PATTERNS) {
    if (pattern.test(host)) {
      throw new Error('Private IP ranges are blocked.');
    }
  }
  return parsed;
}

export function validateUploadedImageDataUri(dataUri: string): { mimeType: string; base64: string; byteLength: number } {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUri.trim());
  if (!match) {
    throw new Error('Image must be a valid base64 PNG, JPEG, or WebP data URI.');
  }
  const mimeType = match[1];
  const base64 = match[2];
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length < 12 || buffer.length > 10 * 1024 * 1024) {
    throw new Error('Uploaded image must be between 12 bytes and 10 MB.');
  }
  // Magic byte verification
  if (mimeType === 'image/png') {
    const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    if (!isPng) throw new Error('File content does not match PNG signature.');
  } else if (mimeType === 'image/jpeg') {
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (!isJpeg) throw new Error('File content does not match JPEG signature.');
  } else if (mimeType === 'image/webp') {
    const isRiff = buffer.subarray(0, 4).toString('ascii') === 'RIFF';
    const isWebp = buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!isRiff || !isWebp) throw new Error('File content does not match WebP signature.');
  }
  return { mimeType, base64, byteLength: buffer.length };
}
