import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { reports, reportCategories, teamCategories, teammates } from '@/lib/db/schema';
import { distribute } from '@/lib/ai/distribute';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';

function roundHours(n: number): number {
  return Math.round(n * 100) / 100;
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
  const jiraActiveRows = jiraRows.filter(c => c.isActive);
  const nonJiraActive = cats.filter(c => c.source !== 'jira_project' && c.isActive);
  // Only ACTIVE Jira rows count toward the total — a deactivated Jira row carries
  // no hours in the report. Using all Jira rows here would shrink the gap and leave
  // the non-Jira distribution short, surfacing as "[x]h remaining" in the editor.
  const jiraHours = roundHours(jiraActiveRows.reduce((sum, c) => sum + c.hours, 0));
  const gapHours = roundHours(report.totalHours - jiraHours);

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
      jiraCategories: jiraActiveRows.map(c => ({ name: c.name, hours: c.hours })),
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
    if (row) updates.push({ id: row.id, hours: roundHours(out.hours) });
  }

  // If the LLM dropped a category, zero it out (it stays active but receives no time).
  const handledIds = new Set(updates.map(u => u.id));
  for (const c of nonJiraActive) {
    if (!handledIds.has(c.id)) updates.push({ id: c.id, hours: 0 });
  }

  // Normalize so the categories sum to gapHours exactly AND only one category
  // carries a fractional part. LLMs both miss the target sum and spread decimals
  // across every row; we want clean whole-hour categories with the leftover
  // fraction (e.g. the .15 of 160.15) landing on a single category.
  //
  // Every active category must also receive at least MIN_HOURS (a whole number, so
  // it doesn't introduce a second fractional row) — flooring a small proportional
  // share to 0 would otherwise starve a category the user activated on purpose.
  if (updates.length > 0) {
    const MIN_HOURS = 1;
    const wholeGap = Math.floor(gapHours);
    // If we can't give everyone the whole-hour minimum, fall back to an equal split
    // (best effort — the gap is simply too small for this many rows).
    if (wholeGap < MIN_HOURS * updates.length) {
      const each = roundHours(gapHours / updates.length);
      for (const u of updates) u.hours = each;
      const drift = roundHours(gapHours - updates.reduce((s, u) => s + u.hours, 0));
      if (Math.abs(drift) > 0.005) updates[0].hours = roundHours(updates[0].hours + drift);
    } else {
      // Work in whole hours first so only the final fractional remainder is non-whole.
      // Reserve the minimum for every row, then distribute the whole-hour surplus by
      // the LLM's ratios (equal split if the LLM returned all zeros).
      const surplus = wholeGap - MIN_HOURS * updates.length;
      const rawSum = updates.reduce((s, u) => s + u.hours, 0);
      if (rawSum <= 0.005) {
        const base = Math.floor(surplus / updates.length);
        for (const u of updates) u.hours = MIN_HOURS + base;
      } else {
        const scale = surplus / rawSum;
        for (const u of updates) u.hours = MIN_HOURS + Math.max(0, Math.floor(u.hours * scale));
      }

      // Order largest-first so extra whole hours go to the biggest rows and the
      // single fractional remainder lands on the largest category (always well
      // above MIN_HOURS, so this never re-zeros anyone).
      updates.sort((a, b) => b.hours - a.hours);

      let remainder = roundHours(gapHours - updates.reduce((s, u) => s + u.hours, 0));
      let i = 0;
      while (remainder >= 1 - 0.005 && updates.length > 0) {
        updates[i % updates.length].hours += 1;
        remainder = roundHours(remainder - 1);
        i++;
      }
      // Whatever fraction is left goes entirely on the largest category.
      if (remainder > 0.005) {
        updates[0].hours = roundHours(updates[0].hours + remainder);
      }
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
