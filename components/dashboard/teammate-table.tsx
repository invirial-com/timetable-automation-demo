'use client';

import { useState } from 'react';
import Link from 'next/link';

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

export function TeammateTable({ rows, teams, month }: TeammateTableProps) {
  const [teamFilter, setTeamFilter] = useState('');

  const filtered = teamFilter ? rows.filter(r => r.teamId === teamFilter) : rows;

  return (
    <div>
      {teams.length > 1 && (
        <div className="mb-4">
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
        </div>
      )}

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
