'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

type ReportStatus = 'To Do' | 'Done' | null;

interface Row {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  teamId: string;
  teamName: string;
  reportId: string | null;
  reportStatus: ReportStatus;
  monthlyHours: number;
}

interface Team {
  id: string;
  name: string;
}

interface TeammateTableProps {
  rows: Row[];
  teams: Team[];
  month: string;
}

function StatusBadge({ status }: { status: ReportStatus }) {
  if (!status) {
    return (
      <span className="px-2 py-0.5 text-xs font-medium text-gray-400 bg-gray-100 rounded-full">
        Not started
      </span>
    );
  }
  if (status === 'Done') {
    return (
      <span className="px-2 py-0.5 text-xs font-medium text-emerald-700 bg-emerald-50 rounded-full">
        Done
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 text-xs font-medium text-amber-700 bg-amber-50 rounded-full">
      To Do
    </span>
  );
}

function HoursCell({
  teammateId,
  month,
  initial,
}: {
  teammateId: string;
  month: string;
  initial: number;
}) {
  const [value, setValue] = useState(String(initial));
  const [saved, setSaved] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState<'ok' | 'err' | null>(null);
  const router = useRouter();

  async function commit() {
    const raw = parseFloat(value);
    if (!Number.isFinite(raw) || raw <= 0) {
      setValue(String(saved));
      return;
    }
    const rounded = Math.round(raw * 100) / 100;
    setValue(String(rounded));
    if (rounded === saved) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/teammates/${teammateId}/monthly-hours`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month, hours: rounded }),
      });
      if (!res.ok) throw new Error('save failed');
      setSaved(rounded);
      setFlash('ok');
      router.refresh();
    } catch {
      setValue(String(saved));
      setFlash('err');
    } finally {
      setSaving(false);
      setTimeout(() => setFlash(null), 1200);
    }
  }

  const ring =
    flash === 'ok'
      ? 'ring-2 ring-emerald-300'
      : flash === 'err'
      ? 'ring-2 ring-red-300'
      : 'focus:ring-2 focus:ring-indigo-500';

  return (
    <input
      type="number"
      min={1}
      step={0.01}
      value={value}
      disabled={saving}
      onChange={e => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={e => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setValue(String(saved));
          (e.target as HTMLInputElement).blur();
        }
      }}
      className={`w-20 rounded-md border border-gray-200 px-2 py-1 text-sm text-right focus:outline-none ${ring} disabled:opacity-50`}
    />
  );
}

export function TeammateTable({ rows, teams, month }: TeammateTableProps) {
  const [teamFilter, setTeamFilter] = useState('');
  const [hideNotStarted, setHideNotStarted] = useState(false);

  // Restore the saved preference on mount (client-only, avoids hydration mismatch).
  useEffect(() => {
    setHideNotStarted(localStorage.getItem('dashboard.hideNotStarted') === 'true');
  }, []);

  useEffect(() => {
    localStorage.setItem('dashboard.hideNotStarted', String(hideNotStarted));
  }, [hideNotStarted]);

  const filtered = rows.filter(
    r =>
      (!teamFilter || r.teamId === teamFilter) &&
      (!hideNotStarted || r.reportStatus !== null)
  );

  return (
    <div>
      <div className="mb-4 flex items-center gap-4">
          {teams.length > 1 && (
            <select
              value={teamFilter}
              onChange={e => setTeamFilter(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All teams</option>
              {teams.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hideNotStarted}
              onChange={e => setHideNotStarted(e.target.checked)}
              className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
            />
            Hide not started
          </label>
        </div>

      {filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400 text-sm">
          No active teammates found.
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="text-left px-5 py-3 font-medium text-gray-500">Name</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Team</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Hours</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map(row => (
                <tr key={row.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-5 py-3.5">
                    <span className="font-medium text-gray-900">
                      {row.firstName} {row.lastName}
                    </span>
                    <span className="block text-xs text-gray-400 mt-0.5">{row.email}</span>
                  </td>
                  <td className="px-5 py-3.5 text-gray-600">{row.teamName}</td>
                  <td className="px-5 py-3.5">
                    <HoursCell
                      key={`${row.id}-${month}-${row.monthlyHours}`}
                      teammateId={row.id}
                      month={month}
                      initial={row.monthlyHours}
                    />
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={row.reportStatus} />
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <Link
                      href={`/reports/${row.id}/${month}`}
                      className="px-3 py-1.5 text-xs font-medium text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors"
                    >
                      View Report
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
