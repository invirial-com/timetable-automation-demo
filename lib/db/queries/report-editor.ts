import { db } from '@/lib/db';
import {
  reports,
  reportCategories,
  teammates,
  teamCategories,
  monthlyDefaults,
  teammateMonthlyHours,
} from '@/lib/db/schema';
import { and, eq, isNull, lt, gt, desc } from 'drizzle-orm';

export async function getTeammateWithTeam(id: string) {
  return db.query.teammates.findFirst({
    where: and(eq(teammates.id, id), isNull(teammates.deletedAt)),
    with: { team: true },
  });
}

export async function getReportWithCategories(teammateId: string, month: string) {
  return db.query.reports.findFirst({
    where: and(eq(reports.teammateId, teammateId), eq(reports.month, month)),
    with: {
      categories: {
        orderBy: [reportCategories.source, reportCategories.name, reportCategories.jiraIssueKey],
      },
    },
  });
}

export async function createReport(teammateId: string, month: string) {
  const teammate = await db.query.teammates.findFirst({
    where: eq(teammates.id, teammateId),
    with: { team: true },
  });
  if (!teammate) throw new Error('Teammate not found');

  // Resolve monthly hours: per-teammate override → global monthly default → 160
  const [override] = await db
    .select({ hours: teammateMonthlyHours.hours })
    .from(teammateMonthlyHours)
    .where(and(eq(teammateMonthlyHours.teammateId, teammateId), eq(teammateMonthlyHours.month, month)))
    .limit(1);

  const [def] = await db
    .select({ hours: monthlyDefaults.defaultHours })
    .from(monthlyDefaults)
    .where(eq(monthlyDefaults.month, month))
    .limit(1);

  const totalHours = override?.hours ?? def?.hours ?? 160;

  return db.transaction(async tx => {
    const [report] = await tx
      .insert(reports)
      .values({
        teammateId,
        month,
        totalHours,
        status: 'To Do',
        teammateName: `${teammate.firstName} ${teammate.lastName}`,
        teamName: teammate.team.name,
      })
      .returning();

    // Find the teammate's most recent prior report (by month, YYYY-MM is lexically ordered)
    const [prior] = await tx
      .select()
      .from(reports)
      .where(and(eq(reports.teammateId, teammateId), lt(reports.month, month)))
      .orderBy(desc(reports.month))
      .limit(1);

    if (prior) {
      // Inherit non-Jira categories from the prior report, preserving active/inactive state.
      // Jira-derived rows are dropped — next Jira fetch repopulates them.
      const inherited = await tx
        .select()
        .from(reportCategories)
        .where(eq(reportCategories.reportId, prior.id));

      const nonJira = inherited.filter(c => c.source !== 'jira_project');
      if (nonJira.length > 0) {
        await tx.insert(reportCategories).values(
          nonJira.map(c => ({
            reportId: report.id,
            name: c.name,
            hours: 0,
            isActive: c.isActive,
            source: c.source,
            teamCategoryId: c.teamCategoryId,
          }))
        );
      }

      // Add team-default categories created since the prior report (active by default).
      const inheritedTeamCatIds = new Set(
        nonJira.map(c => c.teamCategoryId).filter((id): id is string => !!id)
      );
      const newTeamCats = await tx
        .select()
        .from(teamCategories)
        .where(
          and(
            eq(teamCategories.teamId, teammate.teamId),
            isNull(teamCategories.deletedAt),
            gt(teamCategories.createdAt, prior.createdAt)
          )
        );
      const fresh = newTeamCats.filter(c => !inheritedTeamCatIds.has(c.id));
      if (fresh.length > 0) {
        await tx.insert(reportCategories).values(
          fresh.map(c => ({
            reportId: report.id,
            name: c.name,
            hours: 0,
            isActive: true,
            source: 'team_default' as const,
            teamCategoryId: c.id,
          }))
        );
      }
    } else {
      // First report for this teammate — seed from the current team-default categories.
      const teamCats = await tx
        .select()
        .from(teamCategories)
        .where(and(eq(teamCategories.teamId, teammate.teamId), isNull(teamCategories.deletedAt)));
      if (teamCats.length > 0) {
        await tx.insert(reportCategories).values(
          teamCats.map(c => ({
            reportId: report.id,
            name: c.name,
            hours: 0,
            isActive: true,
            source: 'team_default' as const,
            teamCategoryId: c.id,
          }))
        );
      }
    }

    return report;
  });
}

export async function updateReport(reportId: string, data: { totalHours?: number; status?: 'To Do' | 'Done' }) {
  const [report] = await db
    .update(reports)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(reports.id, reportId))
    .returning();
  return report;
}

interface CategoryUpdate {
  id: string;
  hours: number;
  isActive: boolean;
}

export async function bulkUpdateCategories(updates: CategoryUpdate[]) {
  await Promise.all(
    updates.map(u =>
      db
        .update(reportCategories)
        .set({ hours: u.hours, isActive: u.isActive, updatedAt: new Date() })
        .where(eq(reportCategories.id, u.id))
    )
  );
}

export async function addCustomCategory(reportId: string, name: string) {
  const [cat] = await db
    .insert(reportCategories)
    .values({ reportId, name, hours: 0, isActive: true, source: 'custom' })
    .returning();
  return cat;
}

export async function deleteCustomCategory(categoryId: string) {
  await db
    .delete(reportCategories)
    .where(and(eq(reportCategories.id, categoryId), eq(reportCategories.source, 'custom')));
}
