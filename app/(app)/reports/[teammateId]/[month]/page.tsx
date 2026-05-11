import Link from 'next/link';

interface Props {
  params: Promise<{ teammateId: string; month: string }>;
}

export default async function ReportPage({ params }: Props) {
  const { teammateId, month } = await params;

  return (
    <div className="max-w-2xl">
      <Link
        href="/dashboard"
        className="text-sm text-gray-400 hover:text-gray-600 transition-colors mb-4 inline-block"
      >
        ← Dashboard
      </Link>
      <h1 className="text-2xl font-bold text-gray-900">Report</h1>
      <p className="mt-1 text-sm text-gray-500">
        {month} · teammate <code className="text-xs bg-gray-100 px-1 py-0.5 rounded">{teammateId}</code>
      </p>
      <p className="mt-6 text-sm text-gray-400">Report screen coming in Phase 4.</p>
    </div>
  );
}
