import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { resolveSubmittedEmail } from '@/lib/auth/email';
import { getUserByEmail } from '@/lib/db/queries/users';
import {
  createPasswordReset,
  PASSWORD_RESET_TTL_MINUTES,
} from '@/lib/db/queries/password-resets';
import { sendMail } from '@/lib/email/smtp';
import { passwordResetEmail } from '@/lib/email/templates';

const Body = z.object({
  email: z.string().min(3).max(254),
});

// Always returns a generic success so the response does not reveal whether an
// account exists (no user enumeration). The email is only sent when a matching,
// non-disabled account is found.
const GENERIC_OK = { ok: true, ttlMinutes: PASSWORD_RESET_TTL_MINUTES };

export async function POST(req: NextRequest) {
  let parsed;
  try {
    parsed = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid request.', code: 'BAD_REQUEST' }, { status: 400 });
  }

  const resolved = resolveSubmittedEmail(parsed.email);
  if ('error' in resolved) {
    // Don't leak that the email is malformed vs. unknown — respond generically.
    return NextResponse.json(GENERIC_OK);
  }

  const user = await getUserByEmail(resolved.email);
  if (!user || user.disabledAt) {
    return NextResponse.json(GENERIC_OK);
  }

  const { rawToken } = await createPasswordReset(user.id);
  const origin = req.nextUrl.origin;
  const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(rawToken)}`;
  const { subject, html, text } = passwordResetEmail({
    resetUrl,
    ttlMinutes: PASSWORD_RESET_TTL_MINUTES,
  });

  try {
    await sendMail({ to: user.email, subject, html, text });
  } catch (err) {
    console.error('Failed to send password reset email', err);
    // Surface a real error here — the caller asked for a reset for a valid
    // account, so a failed send is worth reporting (still no enumeration risk).
    return NextResponse.json(
      { error: 'Could not send reset email. Try again later.', code: 'EMAIL_FAILED' },
      { status: 502 }
    );
  }

  return NextResponse.json(GENERIC_OK);
}
