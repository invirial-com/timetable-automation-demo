import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getUserByEmail } from '@/lib/db/queries/users';
import { verifyPassword } from '@/lib/auth/passwords';
import { resolveSubmittedEmail } from '@/lib/auth/email';
import { countRecentOtps, issueOtp, OTP_RESEND_MAX, OTP_TTL_MINUTES } from '@/lib/db/queries/otps';
import { issueLoginTicket } from '@/lib/auth/login-tickets';
import { sendMail } from '@/lib/email/smtp';
import { otpEmail } from '@/lib/email/templates';

const Body = z.object({
  email: z.string().min(3).max(254),
  password: z.string().min(1).max(256),
});

const GENERIC_ERROR = { error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' };

export async function POST(req: NextRequest) {
  let parsed;
  try {
    parsed = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid request.', code: 'BAD_REQUEST' }, { status: 400 });
  }

  const resolved = resolveSubmittedEmail(parsed.email);
  if ('error' in resolved) {
    return NextResponse.json(GENERIC_ERROR, { status: 401 });
  }

  const user = await getUserByEmail(resolved.email);
  if (!user || user.disabledAt) {
    return NextResponse.json(GENERIC_ERROR, { status: 401 });
  }

  const ok = await verifyPassword(parsed.password, user.passwordHash);
  if (!ok) {
    return NextResponse.json(GENERIC_ERROR, { status: 401 });
  }

  const recent = await countRecentOtps(user.id, 'login');
  if (recent >= OTP_RESEND_MAX) {
    return NextResponse.json(
      { error: 'Too many codes requested. Try again later.', code: 'RATE_LIMITED' },
      { status: 429 }
    );
  }

  const { code } = await issueOtp(user.id, 'login');
  const { subject, html, text } = otpEmail({ code, ttlMinutes: OTP_TTL_MINUTES, purpose: 'login' });

  try {
    await sendMail({ to: user.email, subject, html, text });
  } catch (err) {
    console.error('Failed to send OTP email', err);
    return NextResponse.json(
      { error: 'Could not send code. Try again later.', code: 'EMAIL_FAILED' },
      { status: 502 }
    );
  }

  const ticket = issueLoginTicket(user.id, user.email);
  return NextResponse.json({ ticket, email: user.email, ttlMinutes: OTP_TTL_MINUTES });
}
