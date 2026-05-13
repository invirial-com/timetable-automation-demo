import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { reports, reportCategories } from '@/lib/db/schema';
import { renderToBuffer } from '@react-pdf/renderer';
import { ReportPdfDocument, type PdfCategoryRow } from '@/lib/export/pdf';
import { and, eq } from 'drizzle-orm';

export const runtime = 'nodejs';

function safeSlug(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

export async function GET(_req: Request, { params }: { params: Promise<{ reportId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { reportId } = await params;
  const report = await db.query.reports.findFirst({ where: eq(reports.id, reportId) });
  if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 });

  const cats = await db
    .select()
    .from(reportCategories)
    .where(and(eq(reportCategories.reportId, reportId), eq(reportCategories.isActive, true)));

  const rows: PdfCategoryRow[] = cats
    .map(c => ({
      name: c.name,
      hours: c.hours,
      source: c.source,
      jiraIssueKey: c.jiraIssueKey,
      jiraIssueSummary: c.jiraIssueSummary,
    }))
    .sort((a, b) => {
      const order = { jira_project: 0, team_default: 1, custom: 2 } as const;
      if (order[a.source] !== order[b.source]) return order[a.source] - order[b.source];
      if (a.name !== b.name) return a.name.localeCompare(b.name);
      return (a.jiraIssueKey ?? '').localeCompare(b.jiraIssueKey ?? '', undefined, { numeric: true });
    });

  const buffer = await renderToBuffer(
    <ReportPdfDocument
      data={{
        teammateName: report.teammateName,
        teamName: report.teamName,
        month: report.month,
        totalHours: report.totalHours,
        status: report.status,
        categories: rows,
        generatedAt: new Date(),
      }}
    />
  );

  const filename = `${safeSlug(report.teammateName)}-${report.month}.pdf`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
