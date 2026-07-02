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

export async function GET(req: Request, { params }: { params: Promise<{ reportId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { reportId } = await params;
  const showSourceParam = new URL(req.url).searchParams.get('showSource');
  const showSource = showSourceParam === '1' || showSourceParam === 'true';
  const report = await db.query.reports.findFirst({
    where: eq(reports.id, reportId),
    with: { teammate: { with: { team: true } } },
  });
  if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 });

  // Prefer the teammate's current name/team over the creation-time snapshot so
  // renames are reflected in the PDF and filename. Fall back to the snapshot if
  // the teammate was deleted.
  const teammateName = report.teammate
    ? `${report.teammate.firstName} ${report.teammate.lastName}`
    : report.teammateName;
  const teamName = report.teammate?.team?.name ?? report.teamName;

  const cats = await db
    .select()
    .from(reportCategories)
    .where(and(eq(reportCategories.reportId, reportId), eq(reportCategories.isActive, true)));

  const rows: PdfCategoryRow[] = cats.map(c => ({
    name: c.name,
    hours: c.hours,
    source: c.source,
    jiraIssueKey: c.jiraIssueKey,
    jiraIssueSummary: c.jiraIssueSummary,
    jiraIssueUrl: c.jiraIssueUrl,
  }));

  const buffer = await renderToBuffer(
    <ReportPdfDocument
      data={{
        teammateName,
        teamName,
        month: report.month,
        totalHours: report.totalHours,
        status: report.status,
        categories: rows,
        generatedAt: new Date(),
        showSource,
      }}
    />
  );

  const filename = `timetable-${safeSlug(teammateName)}-${report.month}.pdf`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
