import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { reports, reportCategories } from '@/lib/db/schema';
import { sheetsClient } from '@/lib/integrations/sheets';
import { and, eq } from 'drizzle-orm';

export const runtime = 'nodejs';

export async function POST(_req: Request, { params }: { params: Promise<{ reportId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { reportId } = await params;
  const report = await db.query.reports.findFirst({ where: eq(reports.id, reportId) });
  if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 });

  if (report.status !== 'Done') {
    return NextResponse.json(
      {
        error: 'Report must be Done before exporting to Sheets. Balance the active sum to total hours and save.',
        code: 'NOT_DONE',
      },
      { status: 400 }
    );
  }

  const cats = await db
    .select()
    .from(reportCategories)
    .where(and(eq(reportCategories.reportId, reportId), eq(reportCategories.isActive, true)));

  const categories = cats
    .map(c => ({ name: c.name, hours: c.hours }))
    .sort((a, b) => a.name.localeCompare(b.name));

  try {
    const url = await sheetsClient.createAndShare({
      teammateName: report.teammateName,
      teamName: report.teamName,
      month: report.month,
      totalHours: report.totalHours,
      categories,
    });
    return NextResponse.json({ url });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Failed to export to Sheets',
        code: 'SHEETS_FAILED',
      },
      { status: 502 }
    );
  }
}
