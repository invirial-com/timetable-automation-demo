import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { reports, reportCategories, teammates } from '@/lib/db/schema';
import { jiraClient } from '@/lib/integrations/jira';
import { and, eq } from 'drizzle-orm';

function roundOneDecimal(n: number): number {
  return Math.round(n * 10) / 10;
}

export async function POST(_req: Request, { params }: { params: Promise<{ reportId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { reportId } = await params;

  const report = await db.query.reports.findFirst({ where: eq(reports.id, reportId) });
  if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 });

  const teammate = await db.query.teammates.findFirst({
    where: eq(teammates.id, report.teammateId),
  });
  if (!teammate) return NextResponse.json({ error: 'Teammate not found' }, { status: 404 });

  let worklogs;
  try {
    worklogs = await jiraClient.getWorklogs(teammate.email, report.month);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Failed to fetch Jira hours',
        code: 'JIRA_FAILED',
      },
      { status: 502 }
    );
  }

  // Round to one decimal place and drop zero-hour issues
  const issues = worklogs
    .map(w => ({ ...w, hours: roundOneDecimal(w.hours) }))
    .filter(w => w.hours > 0);

  const inserted = await db.transaction(async tx => {
    await tx
      .delete(reportCategories)
      .where(
        and(eq(reportCategories.reportId, reportId), eq(reportCategories.source, 'jira_project'))
      );
    if (issues.length === 0) return [];
    return tx
      .insert(reportCategories)
      .values(
        issues.map(i => ({
          reportId,
          name: i.projectKey,
          hours: i.hours,
          isActive: true,
          source: 'jira_project' as const,
          jiraIssueKey: i.issueKey,
          jiraIssueSummary: i.issueSummary,
          jiraIssueUrl: i.issueUrl,
        }))
      )
      .returning();
  });

  const jiraHours = roundOneDecimal(inserted.reduce((sum, c) => sum + c.hours, 0));
  const gap = roundOneDecimal(report.totalHours - jiraHours);

  return NextResponse.json({
    jiraHours,
    gap,
    issues: inserted,
    overTotal: jiraHours > report.totalHours,
  });
}
