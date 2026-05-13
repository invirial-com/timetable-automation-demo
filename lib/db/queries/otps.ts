import { db } from '@/lib/db';
import { authOtps } from '@/lib/db/schema';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';

export const OTP_TTL_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_WINDOW_MINUTES = 10;
export const OTP_RESEND_MAX = 3;

export type OtpPurpose = 'login' | 'signup';

function generateCode(): string {
  // 6-digit numeric, no leading-zero stripping
  const n = crypto.randomInt(0, 1_000_000);
  return n.toString().padStart(6, '0');
}

export async function issueOtp(
  userId: string,
  purpose: OtpPurpose
): Promise<{ code: string; expiresAt: Date }> {
  // Invalidate any active codes for this (user, purpose)
  await db
    .update(authOtps)
    .set({ consumedAt: new Date() })
    .where(
      and(
        eq(authOtps.userId, userId),
        eq(authOtps.purpose, purpose),
        isNull(authOtps.consumedAt)
      )
    );

  const code = generateCode();
  const codeHash = await bcrypt.hash(code, 8);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  await db.insert(authOtps).values({
    userId,
    purpose,
    codeHash,
    expiresAt,
  });

  return { code, expiresAt };
}

export async function countRecentOtps(
  userId: string,
  purpose: OtpPurpose
): Promise<number> {
  const since = new Date(Date.now() - OTP_RESEND_WINDOW_MINUTES * 60 * 1000);
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(authOtps)
    .where(
      and(
        eq(authOtps.userId, userId),
        eq(authOtps.purpose, purpose),
        gt(authOtps.createdAt, since)
      )
    );
  return row?.count ?? 0;
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: 'no_code' | 'expired' | 'too_many_attempts' | 'bad_code' };

export async function verifyOtp(
  userId: string,
  purpose: OtpPurpose,
  code: string
): Promise<VerifyResult> {
  const rows = await db
    .select()
    .from(authOtps)
    .where(
      and(
        eq(authOtps.userId, userId),
        eq(authOtps.purpose, purpose),
        isNull(authOtps.consumedAt)
      )
    )
    .orderBy(desc(authOtps.createdAt))
    .limit(1);

  const otp = rows[0];
  if (!otp) return { ok: false, reason: 'no_code' };

  if (otp.expiresAt.getTime() < Date.now()) {
    await db.update(authOtps).set({ consumedAt: new Date() }).where(eq(authOtps.id, otp.id));
    return { ok: false, reason: 'expired' };
  }

  if (otp.attempts >= OTP_MAX_ATTEMPTS) {
    await db.update(authOtps).set({ consumedAt: new Date() }).where(eq(authOtps.id, otp.id));
    return { ok: false, reason: 'too_many_attempts' };
  }

  const matches = await bcrypt.compare(code, otp.codeHash);
  if (!matches) {
    await db
      .update(authOtps)
      .set({ attempts: otp.attempts + 1 })
      .where(eq(authOtps.id, otp.id));
    return { ok: false, reason: 'bad_code' };
  }

  await db.update(authOtps).set({ consumedAt: new Date() }).where(eq(authOtps.id, otp.id));
  return { ok: true };
}
