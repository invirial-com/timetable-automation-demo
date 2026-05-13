import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getTeammateWithTeam } from '@/lib/db/queries/report-editor';
import { getReportWithCategories } from '@/lib/db/queries/report-editor';
import { StartReportButton } from '@/components/report/start-report-button';
import { ReportEditor } from '@/components/report/report-editor';

interface Props {
  params: Promise<{ teammateId: string; month: string }>;
}

function formatMonth(month: string): string {
  return new Date(`${month}-15`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export default async function ReportPage({ params }: Props) {
  const { teammateId, month } = await params;

  const teammate = await getTeammateWithTeam(teammateId);
  if (!teammate) notFound();

  const report = await getReportWithCategories(teammateId, month);

  return (
    <div className="max-w-2xl">
      <Link
        href={`/dashboard?month=${month}`}
        className="text-sm text-gray-400 hover:text-gray-600 transition-colors mb-5 inline-block"
      >
        ← Dashboard
      </Link>

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">
          {teammate.firstName} {teammate.lastName}
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          {teammate.team.name} · {formatMonth(month)}
        </p>
      </div>

      {!report ? (
        <StartReportButton teammateId={teammateId} month={month} />
      ) : (
        <ReportEditor
          reportId={report.id}
          initialTotalHours={report.totalHours}
          initialStatus={report.status}
          initialCategories={report.categories.map(c => ({
            id: c.id,
            name: c.name,
            hours: c.hours,
            isActive: c.isActive,
            source: c.source,
            jiraIssueKey: c.jiraIssueKey,
            jiraIssueSummary: c.jiraIssueSummary,
            jiraIssueUrl: c.jiraIssueUrl,
          }))}
        />
      )}
    </div>
  );
}
