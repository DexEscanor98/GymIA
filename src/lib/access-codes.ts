import { DAY_MS } from './domain';

export const USERNAME_REGEX = /^[a-z0-9][a-z0-9._-]{2,23}$/;
export const ACCESS_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{0,23}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function isValidUsername(raw: string): boolean {
  return USERNAME_REGEX.test(normalizeUsername(raw));
}

export function normalizeAccessCode(raw: string): string {
  return raw.trim().replace(/^#+/, '').replace(/\s+/g, '').toUpperCase();
}

export function isValidAccessCode(raw: string): boolean {
  return ACCESS_CODE_REGEX.test(normalizeAccessCode(raw));
}

export function membershipDaysLeft(endsAt: Date, now = new Date()): number {
  return Math.ceil((endsAt.getTime() - now.getTime()) / DAY_MS);
}

export function expiringWarning(daysLeft: number): string | null {
  if (daysLeft > 5) return null;
  if (daysLeft <= 1) return 'Recuerda actualizar tu membresía: vence hoy.';
  return `Recuerda actualizar tu membresía: vence en ${daysLeft} días.`;
}

export function nextNumericAccessCode(existingCodes: (string | null | undefined)[]): string {
  const used = new Set(
    existingCodes.filter((c): c is string => Boolean(c)).map((c) => c.trim().toUpperCase()),
  );
  let maxNum = 1000;
  for (const code of used) {
    if (/^\d{1,7}$/.test(code)) {
      const value = Number.parseInt(code, 10);
      if (value > maxNum) maxNum = value;
    }
  }
  let candidate = maxNum + 1;
  while (used.has(String(candidate))) candidate += 1;
  return String(candidate);
}
