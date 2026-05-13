import { db } from '@/lib/db';
import { invites } from '@/lib/db/schema';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { normalizeEmail } from '@/lib/auth/email';

export const INVITE_TTL_DAYS = 7;

export type InviteRow = typeof invites.$inferSelect;

function generateRawToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export async function createInvite(input: {
  email: string;
  invitedByUserId: string;
}): Promise<{ invite: InviteRow; rawToken: string }> {
  const rawToken = generateRawToken();
  const tokenHash = await bcrypt.hash(rawToken, 8);
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);

  const [row] = await db
    .insert(invites)
    .values({
      email: normalizeEmail(input.email),
      tokenHash,
      invitedByUserId: input.invitedByUserId,
      expiresAt,
    })
    .returning();

  return { invite: row, rawToken };
}

export async function listInvitesByUser(userId: string): Promise<InviteRow[]> {
  return db
    .select()
    .from(invites)
    .where(eq(invites.invitedByUserId, userId))
    .orderBy(desc(invites.createdAt));
}

export async function findValidInviteByToken(rawToken: string): Promise<InviteRow | null> {
  // Active = not consumed, not expired. Bcrypt forces a per-row check.
  const candidates = await db
    .select()
    .from(invites)
    .where(and(isNull(invites.consumedAt), gt(invites.expiresAt, new Date())))
    .orderBy(desc(invites.createdAt))
    .limit(50);

  for (const row of candidates) {
    if (await bcrypt.compare(rawToken, row.tokenHash)) return row;
  }
  return null;
}

export async function consumeInvite(id: string): Promise<void> {
  await db.update(invites).set({ consumedAt: new Date() }).where(eq(invites.id, id));
}
