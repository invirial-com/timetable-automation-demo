import { db } from '@/lib/db';
import { passwordResets } from '@/lib/db/schema';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

export const PASSWORD_RESET_TTL_MINUTES = 30;

export type PasswordResetRow = typeof passwordResets.$inferSelect;

function generateRawToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export async function createPasswordReset(
  userId: string
): Promise<{ reset: PasswordResetRow; rawToken: string }> {
  // Invalidate any active reset tokens for this user first.
  await db
    .update(passwordResets)
    .set({ consumedAt: new Date() })
    .where(and(eq(passwordResets.userId, userId), isNull(passwordResets.consumedAt)));

  const rawToken = generateRawToken();
  const tokenHash = await bcrypt.hash(rawToken, 8);
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000);

  const [row] = await db
    .insert(passwordResets)
    .values({ userId, tokenHash, expiresAt })
    .returning();

  return { reset: row, rawToken };
}

export async function findValidPasswordResetByToken(
  rawToken: string
): Promise<PasswordResetRow | null> {
  // Active = not consumed, not expired. Bcrypt forces a per-row check.
  const candidates = await db
    .select()
    .from(passwordResets)
    .where(and(isNull(passwordResets.consumedAt), gt(passwordResets.expiresAt, new Date())))
    .orderBy(desc(passwordResets.createdAt))
    .limit(50);

  for (const row of candidates) {
    if (await bcrypt.compare(rawToken, row.tokenHash)) return row;
  }
  return null;
}

export async function consumePasswordReset(id: string): Promise<void> {
  await db.update(passwordResets).set({ consumedAt: new Date() }).where(eq(passwordResets.id, id));
}
