import { db } from '@/lib/db';
import { teammates, teams, reports, monthlyDefaults, teammateMonthlyHours } from '@/lib/db/schema';
import { and, eq, isNull } from 'drizzle-orm';

export async function getDashboardRows(month: string) {
  const [def] = await db
    .select({ hours: monthlyDefaults.defaultHours })
    .from(monthlyDefaults)
    .where(eq(monthlyDefaults.month, month))
    .limit(1);
  const fallbackHours = def?.hours ?? 160;

  const rows = await db
    .select({
      id: teammates.id,
      firstName: teammates.firstName,
      lastName: teammates.lastName,
      email: teammates.email,
      teamId: teammates.teamId,
      teamName: teams.name,
      reportId: reports.id,
      reportStatus: reports.status,
      reportTotalHours: reports.totalHours,
      overrideHours: teammateMonthlyHours.hours,
    })
    .from(teammates)
    .innerJoin(teams, and(eq(teammates.teamId, teams.id), isNull(teams.deletedAt)))
    .leftJoin(
      reports,
      and(eq(reports.teammateId, teammates.id), eq(reports.month, month))
    )
    .leftJoin(
      teammateMonthlyHours,
      and(
        eq(teammateMonthlyHours.teammateId, teammates.id),
        eq(teammateMonthlyHours.month, month)
      )
    )
    .where(and(isNull(teammates.deletedAt), eq(teammates.isActive, true)))
    .orderBy(teams.name, teammates.firstName, teammates.lastName);

  return rows.map(r => ({
    ...r,
    monthlyHours: r.reportTotalHours ?? r.overrideHours ?? fallbackHours,
  }));
}

export async function getMonthlyHours(teammateId: string, month: string): Promise<number> {
  const [override] = await db
    .select({ hours: teammateMonthlyHours.hours })
    .from(teammateMonthlyHours)
    .where(
      and(eq(teammateMonthlyHours.teammateId, teammateId), eq(teammateMonthlyHours.month, month))
    )
    .limit(1);

  if (override) return override.hours;

  const [def] = await db
    .select({ hours: monthlyDefaults.defaultHours })
    .from(monthlyDefaults)
    .where(eq(monthlyDefaults.month, month))
    .limit(1);

  return def?.hours ?? 160;
}
