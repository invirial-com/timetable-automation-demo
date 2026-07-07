import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { asc, eq, sql } from 'drizzle-orm';
import { normalizeEmail } from '@/lib/auth/email';

export type UserRow = typeof users.$inferSelect;

export async function getUserByEmail(email: string): Promise<UserRow | undefined> {
  const rows = await db.select().from(users).where(eq(users.email, normalizeEmail(email))).limit(1);
  return rows[0];
}

export async function getUserById(id: string): Promise<UserRow | undefined> {
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return rows[0];
}

export async function createUser(input: {
  email: string;
  name: string;
  passwordHash: string;
  emailVerified?: boolean;
  invitedByUserId?: string | null;
}): Promise<UserRow> {
  const [row] = await db
    .insert(users)
    .values({
      email: normalizeEmail(input.email),
      name: input.name.trim(),
      passwordHash: input.passwordHash,
      emailVerifiedAt: input.emailVerified ? new Date() : null,
      invitedByUserId: input.invitedByUserId ?? null,
    })
    .returning();
  return row;
}

export async function markEmailVerified(userId: string): Promise<void> {
  await db
    .update(users)
    .set({ emailVerifiedAt: new Date(), updatedAt: new Date() })
    .where(eq(users.id, userId));
}

export async function updateUserPassword(userId: string, passwordHash: string): Promise<void> {
  await db
    .update(users)
    .set({ passwordHash, updatedAt: new Date() })
    .where(eq(users.id, userId));
}

export async function recordLogin(userId: string): Promise<void> {
  await db
    .update(users)
    .set({ lastLoginAt: new Date(), updatedAt: new Date() })
    .where(eq(users.id, userId));
}

export async function listUsers(): Promise<UserRow[]> {
  return db.select().from(users).orderBy(asc(users.email));
}

export async function setUserDisabled(userId: string, disabled: boolean): Promise<void> {
  await db
    .update(users)
    .set({ disabledAt: disabled ? new Date() : null, updatedAt: new Date() })
    .where(eq(users.id, userId));
}

// IDs of all accounts in the invitation subtree rooted at the given user
// (children, grandchildren, etc — root itself NOT included).
export async function getDescendantUserIds(rootUserId: string): Promise<string[]> {
  const rows = (await db.execute<{ id: string }>(sql`
    WITH RECURSIVE descendants AS (
      SELECT id, invited_by_user_id
      FROM users
      WHERE invited_by_user_id = ${rootUserId}
      UNION ALL
      SELECT u.id, u.invited_by_user_id
      FROM users u
      JOIN descendants d ON u.invited_by_user_id = d.id
    )
    SELECT id FROM descendants
  `)) as unknown as { id: string }[];
  return rows.map(r => r.id);
}
