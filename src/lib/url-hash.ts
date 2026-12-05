import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';

function secretKey(): Buffer {
  const secret = process.env.BETTER_AUTH_SECRET || 'gymia-dev-url-hash-fallback-secret';
  return createHash('sha256').update(secret).digest();
}

/**
 * Seals a short payload into an opaque, tamper-proof URL-safe token (AES-256-GCM)
 * so raw database IDs, emails, or sensitive params are never exposed in URLs.
 */
export function sealUrlToken(purpose: string, payload: string): string {
  const key = secretKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(purpose, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

export function openUrlToken(purpose: string, token: string): string | null {
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;
    const raw = Buffer.from(token, 'base64url');
    if (raw.length < 29 || raw.toString('base64url') !== token) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const encrypted = raw.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', secretKey(), iv);
    decipher.setAAD(Buffer.from(purpose, 'utf8'));
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

/**
 * Deterministic short URL hash for opaque internal route paths (e.g. /g/<hash>).
 */
export function hashRouteSlug(routeKey: string): string {
  return createHmac('sha256', secretKey())
    .update(`route:${routeKey}`)
    .digest('base64url')
    .slice(0, 16);
}
