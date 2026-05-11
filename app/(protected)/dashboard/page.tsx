import { getDashboardRows } from '@/lib/db/queries/reports';
import { MonthPicker } from '@/components/dashboard/month-picker';
import { TeammateTable } from '@/components/dashboard/teammate-table';

interface Props {
  searchParams: Promise<{ month?: string }>;
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default async function DashboardPage({ searchParams }: Props) {
  const { month = currentMonth() } = await searchParams;
  const rows = await getDashboardRows(month);

  const teams = Array.from(new Map(rows.map(r => [r.teamId, r.teamName])).entries()).map(
    ([id, name]) => ({ id, name })
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="mt-1 text-sm text-gray-500">Monthly report status for all teammates</p>
        </div>
        <MonthPicker month={month} />
      </div>

      <TeammateTable rows={rows} teams={teams} month={month} />
    </div>
  );
}
