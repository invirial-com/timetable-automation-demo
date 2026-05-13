import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyLoginTicket } from '@/lib/auth/login-tickets';
import { countRecentOtps, issueOtp, OTP_RESEND_MAX, OTP_TTL_MINUTES } from '@/lib/db/queries/otps';
import { getUserById } from '@/lib/db/queries/users';
import { sendMail } from '@/lib/email/smtp';
import { otpEmail } from '@/lib/email/templates';

const Body = z.object({ ticket: z.string().min(10) });

export async function POST(req: NextRequest) {
  let parsed;
  try {
    parsed = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid request.', code: 'BAD_REQUEST' }, { status: 400 });
  }

  const payload = verifyLoginTicket(parsed.ticket);
  if (!payload) {
    return NextResponse.json(
      { error: 'Session expired. Please sign in again.', code: 'TICKET_INVALID' },
      { status: 401 }
    );
  }

  const recent = await countRecentOtps(payload.userId, 'login');
  if (recent >= OTP_RESEND_MAX) {
    return NextResponse.json(
      { error: 'Too many codes requested. Try again later.', code: 'RATE_LIMITED' },
      { status: 429 }
    );
  }

  const user = await getUserById(payload.userId);
  if (!user) {
    return NextResponse.json({ error: 'Account not found.', code: 'NOT_FOUND' }, { status: 404 });
  }

  const { code } = await issueOtp(user.id, 'login');
  const { subject, html, text } = otpEmail({ code, ttlMinutes: OTP_TTL_MINUTES, purpose: 'login' });

  try {
    await sendMail({ to: user.email, subject, html, text });
  } catch (err) {
    console.error('Failed to resend OTP email', err);
    return NextResponse.json(
      { error: 'Could not send code. Try again later.', code: 'EMAIL_FAILED' },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true });
}
