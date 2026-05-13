export const ALLOWED_DOMAIN = 'invirial.com';

function flag(name: string, def = true): boolean {
  const v = process.env[name];
  if (v === undefined) return def;
  return !(v === 'false' || v === '0' || v === '');
}

// Server-side gate. When false, any domain is accepted (for testing).
export function isInvirialOnly(): boolean {
  return flag('USE_INVIRIAL_ONLY', true);
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isAllowedDomain(email: string): boolean {
  if (!isInvirialOnly()) return email.includes('@');
  return normalizeEmail(email).endsWith(`@${ALLOWED_DOMAIN}`);
}

export function emailFromLocalpart(localpart: string): string {
  const cleaned = localpart.trim().toLowerCase();
  return `${cleaned}@${ALLOWED_DOMAIN}`;
}

// Used by API routes that accept either "localpart" (domain-locked) or a full email
// (when USE_INVIRIAL_ONLY=false). Returns a normalized full email or an error code.
export function resolveSubmittedEmail(input: string): { email: string } | { error: string } {
  const cleaned = input.trim().toLowerCase().replace(/\s/g, '');
  if (!cleaned) return { error: 'Email is required.' };

  if (cleaned.includes('@')) {
    // Treat as full email
    const parts = cleaned.split('@');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return { error: 'Invalid email.' };
    if (!/^[a-z0-9._+-]+$/.test(parts[0])) return { error: 'Invalid email.' };
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(parts[1])) return { error: 'Invalid email.' };
    const email = cleaned;
    if (isInvirialOnly() && !email.endsWith(`@${ALLOWED_DOMAIN}`)) {
      return { error: `Email must be @${ALLOWED_DOMAIN}.` };
    }
    return { email };
  }

  // Localpart-only — only valid when domain-locked
  if (!isInvirialOnly()) {
    return { error: 'Please enter a full email address.' };
  }
  if (!/^[a-z0-9._+-]+$/.test(cleaned)) return { error: 'Invalid email username.' };
  return { email: emailFromLocalpart(cleaned) };
}
