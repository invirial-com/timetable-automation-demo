import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { reports, reportCategories } from '@/lib/db/schema';
import { distribute } from '@/lib/ai/distribute';
import { eq } from 'drizzle-orm';

function roundOneDecimal(n: number): number {
  return Math.round(n * 10) / 10;
}

export async function POST(_req: Request, { params }: { params: Promise<{ reportId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { reportId } = await params;
  const report = await db.query.reports.findFirst({ where: eq(reports.id, reportId) });
  if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 });

  const cats = await db
    .select()
    .from(reportCategories)
    .where(eq(reportCategories.reportId, reportId));

  const jiraRows = cats.filter(c => c.source === 'jira_project');
  const nonJiraActive = cats.filter(c => c.source !== 'jira_project' && c.isActive);
  const jiraHours = roundOneDecimal(jiraRows.reduce((sum, c) => sum + c.hours, 0));
  const gapHours = roundOneDecimal(report.totalHours - jiraHours);

  if (gapHours < 0) {
    return NextResponse.json(
      {
        error: `Jira hours (${jiraHours}h) exceed monthly total (${report.totalHours}h). Resolve before distributing.`,
        code: 'JIRA_OVER_TOTAL',
      },
      { status: 400 }
    );
  }

  if (nonJiraActive.length === 0) {
    return NextResponse.json(
      {
        error: 'No active non-Jira categories to distribute into. Activate or add at least one category.',
        code: 'NO_ACTIVE_CATEGORIES',
      },
      { status: 400 }
    );
  }

  let result;
  try {
    result = await distribute({
      activeCategories: nonJiraActive.map(c => c.name),
      jiraCategories: jiraRows.map(c => ({ name: c.name, hours: c.hours })),
      totalMonthlyHours: report.totalHours,
      gapHours,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'LLM distribution failed',
        code: 'LLM_FAILED',
      },
      { status: 502 }
    );
  }

  // Map LLM output back to category IDs by name. LLM may rename slightly; match
  // case-insensitively as a defensive fallback.
  const byName = new Map(nonJiraActive.map(c => [c.name.toLowerCase(), c]));
  const updates: Array<{ id: string; hours: number }> = [];
  for (const out of result.categories) {
    const row = byName.get(out.name.toLowerCase());
    if (row) updates.push({ id: row.id, hours: roundOneDecimal(out.hours) });
  }

  // If the LLM dropped a category, zero it out (it stays active but receives no time).
  const handledIds = new Set(updates.map(u => u.id));
  for (const c of nonJiraActive) {
    if (!handledIds.has(c.id)) updates.push({ id: c.id, hours: 0 });
  }

  await db.transaction(async tx => {
    await Promise.all(
      updates.map(u =>
        tx
          .update(reportCategories)
          .set({ hours: u.hours, updatedAt: new Date() })
          .where(eq(reportCategories.id, u.id))
      )
    );
  });

  const fresh = await db
    .select()
    .from(reportCategories)
    .where(eq(reportCategories.reportId, reportId));

  return NextResponse.json({
    jiraHours,
    gapHours,
    categories: fresh,
  });
}
