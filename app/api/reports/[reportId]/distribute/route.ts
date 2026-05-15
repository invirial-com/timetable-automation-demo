import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { reports, reportCategories, teamCategories, teammates } from '@/lib/db/schema';
import { distribute } from '@/lib/ai/distribute';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';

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

  // Sync this report's team_default rows to the team's current categories so the
  // LLM distributes into an up-to-date set. Two cases handled:
  //   1. Prune rows whose team_categories row was soft-deleted after the report
  //      was created — they shouldn't get hours and shouldn't be shown to the LLM.
  //   2. Insert rows for active team_categories that don't yet exist on this
  //      report — e.g., a category added to the team after the report went Done.
  // Custom and Jira rows are never touched here.
  const teamCatRefs = await db
    .select({ id: reportCategories.teamCategoryId })
    .from(reportCategories)
    .where(
      and(
        eq(reportCategories.reportId, reportId),
        eq(reportCategories.source, 'team_default'),
        isNotNull(reportCategories.teamCategoryId)
      )
    );
  const referencedIds = teamCatRefs
    .map(r => r.id)
    .filter((id): id is string => !!id);

  const liveTeamCats = await db
    .select()
    .from(teamCategories)
    .where(and(eq(teamCategories.teamId, teammate.teamId), isNull(teamCategories.deletedAt)));
  const liveTeamCatIds = new Set(liveTeamCats.map(c => c.id));
  const missingTeamCats = liveTeamCats.filter(c => !referencedIds.includes(c.id));

  if (referencedIds.length > 0) {
    const staleIds = referencedIds.filter(id => !liveTeamCatIds.has(id));
    if (staleIds.length > 0) {
      await db
        .delete(reportCategories)
        .where(
          and(
            eq(reportCategories.reportId, reportId),
            eq(reportCategories.source, 'team_default'),
            inArray(reportCategories.teamCategoryId, staleIds)
          )
        );
    }
  }

  if (missingTeamCats.length > 0) {
    await db.insert(reportCategories).values(
      missingTeamCats.map(c => ({
        reportId,
        name: c.name,
        hours: 0,
        isActive: true,
        source: 'team_default' as const,
        teamCategoryId: c.id,
      }))
    );
  }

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

  // LLMs sometimes return hours that don't sum to gapHours even with strict prompts
  // and JSON schemas. Rescale to guarantee the gap is filled exactly — otherwise
  // the UI sits below totalHours and the report can't be saved.
  const sumOut = roundOneDecimal(updates.reduce((s, u) => s + u.hours, 0));
  if (Math.abs(sumOut - gapHours) > 0.05) {
    if (sumOut > 0.05) {
      const scale = gapHours / sumOut;
      for (const u of updates) u.hours = roundOneDecimal(u.hours * scale);
    } else {
      // LLM returned all zeros — fall back to equal split.
      const each = roundOneDecimal(gapHours / updates.length);
      for (const u of updates) u.hours = each;
    }
    // Absorb rounding drift on the largest entry so the total is exact.
    const drift = roundOneDecimal(
      gapHours - updates.reduce((s, u) => s + u.hours, 0)
    );
    if (Math.abs(drift) > 0.05 && updates.length > 0) {
      let largest = updates[0];
      for (const u of updates) if (u.hours > largest.hours) largest = u;
      largest.hours = Math.max(0, roundOneDecimal(largest.hours + drift));
    }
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
