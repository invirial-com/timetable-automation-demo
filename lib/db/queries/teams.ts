import { db } from '@/lib/db';
import { teams, teammates, teamCategories } from '@/lib/db/schema';
import { and, count, eq, isNull } from 'drizzle-orm';

export async function getTeams() {
  return db
    .select({
      id: teams.id,
      name: teams.name,
      createdAt: teams.createdAt,
      deletedAt: teams.deletedAt,
      teammateCount: count(teammates.id),
    })
    .from(teams)
    .leftJoin(
      teammates,
      and(eq(teammates.teamId, teams.id), isNull(teammates.deletedAt), eq(teammates.isActive, true))
    )
    .groupBy(teams.id, teams.name, teams.createdAt, teams.deletedAt)
    .orderBy(teams.name);
}

export async function getTeamById(id: string) {
  const rows = await db.query.teams.findFirst({
    where: and(eq(teams.id, id), isNull(teams.deletedAt)),
    with: {
      categories: {
        orderBy: teamCategories.name,
      },
      teammates: {
        orderBy: [teammates.firstName, teammates.lastName],
      },
    },
  });
  return rows ?? null;
}

export async function createTeam(name: string) {
  const [team] = await db.insert(teams).values({ name }).returning();
  return team;
}

export async function updateTeam(id: string, name: string) {
  const [team] = await db
    .update(teams)
    .set({ name, updatedAt: new Date() })
    .where(eq(teams.id, id))
    .returning();
  return team;
}

export async function softDeleteTeam(id: string) {
  await db
    .update(teams)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(eq(teams.id, id));
}

export async function restoreTeam(id: string) {
  const [team] = await db
    .update(teams)
    .set({ deletedAt: null, updatedAt: new Date() })
    .where(eq(teams.id, id))
    .returning();
  return team;
}
