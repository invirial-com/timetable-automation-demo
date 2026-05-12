import { db } from '@/lib/db';
import { teammates } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';

interface CreateTeammateData {
  firstName: string;
  lastName: string;
  email: string;
  teamId: string;
}

interface UpdateTeammateData {
  firstName?: string;
  lastName?: string;
  email?: string;
  teamId?: string;
}

export async function createTeammate(data: CreateTeammateData) {
  const [teammate] = await db.insert(teammates).values(data).returning();
  return teammate;
}

export async function updateTeammate(id: string, data: UpdateTeammateData) {
  const [teammate] = await db
    .update(teammates)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(teammates.id, id))
    .returning();
  return teammate;
}

export async function setTeammateActive(id: string, isActive: boolean) {
  const [teammate] = await db
    .update(teammates)
    .set({ isActive, updatedAt: new Date() })
    .where(eq(teammates.id, id))
    .returning();
  return teammate;
}

export async function softDeleteTeammate(id: string) {
  await db
    .update(teammates)
    .set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() })
    .where(eq(teammates.id, id));
}

export async function restoreTeammate(id: string) {
  const [teammate] = await db
    .update(teammates)
    .set({ deletedAt: null, isActive: false, updatedAt: new Date() })
    .where(eq(teammates.id, id))
    .returning();
  return teammate;
}
