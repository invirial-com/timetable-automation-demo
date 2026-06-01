import { db } from '@/lib/db';
import { teammates, teams } from '@/lib/db/schema';
import { eq, sql } from 'drizzle-orm';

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

export interface TeammateEmailConflictInfo {
  teamId: string;
  teamName: string | null;
  firstName: string;
  lastName: string;
}

export class TeammateEmailConflictError extends Error {
  constructor(public email: string, public conflict: TeammateEmailConflictInfo) {
    super(`Teammate with email ${email} already exists`);
    this.name = 'TeammateEmailConflictError';
  }
}

export async function createTeammate(data: CreateTeammateData) {
  const normalizedEmail = data.email.trim().toLowerCase();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(teammates)
      .where(sql`lower(${teammates.email}) = ${normalizedEmail}`)
      .limit(1);

    if (existing) {
      if (existing.deletedAt) {
        const [revived] = await tx
          .update(teammates)
          .set({
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            teamId: data.teamId,
            isActive: true,
            deletedAt: null,
            updatedAt: new Date(),
          })
          .where(eq(teammates.id, existing.id))
          .returning();
        return revived;
      }
      const [team] = await tx
        .select({ name: teams.name })
        .from(teams)
        .where(eq(teams.id, existing.teamId))
        .limit(1);
      throw new TeammateEmailConflictError(data.email, {
        teamId: existing.teamId,
        teamName: team?.name ?? null,
        firstName: existing.firstName,
        lastName: existing.lastName,
      });
    }

    const [teammate] = await tx.insert(teammates).values(data).returning();
    return teammate;
  });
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
