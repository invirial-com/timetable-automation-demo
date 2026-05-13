export const ALLOWED_DOMAIN = 'invirial.com';

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isAllowedDomain(email: string): boolean {
  return normalizeEmail(email).endsWith(`@${ALLOWED_DOMAIN}`);
}

export function emailFromLocalpart(localpart: string): string {
  const cleaned = localpart.trim().toLowerCase();
  return `${cleaned}@${ALLOWED_DOMAIN}`;
}
