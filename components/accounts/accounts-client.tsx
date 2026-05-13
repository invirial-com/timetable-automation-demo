'use client';

import { useState } from 'react';

interface Account {
  id: string;
  email: string;
  name: string;
  invitedByUserId: string | null;
  disabledAt: string | null;
  createdAt: string;
  lastLoginAt: string | null;
}

function fmt(iso: string | null) {
  return iso ? new Date(iso).toLocaleString() : '—';
}

export function AccountsClient({
  currentUserId,
  manageableIds,
  initialAccounts,
}: {
  currentUserId: string;
  manageableIds: string[];
  initialAccounts: Account[];
}) {
  const manageable = new Set(manageableIds);
  const [accounts, setAccounts] = useState<Account[]>(initialAccounts);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function toggle(account: Account) {
    setBusyId(account.id);
    setError('');
    const nextDisabled = !account.disabledAt;
    try {
      const res = await fetch(`/api/accounts/${account.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ disabled: nextDisabled }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? 'Could not update account.');
        return;
      }
      setAccounts(prev =>
        prev.map(a =>
          a.id === account.id ? { ...a, disabledAt: nextDisabled ? new Date().toISOString() : null } : a
        )
      );
    } catch {
      setError('Network error. Try again.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2">
          {error}
        </div>
      )}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="text-left px-4 py-2 font-medium">Name</th>
              <th className="text-left px-4 py-2 font-medium">Email</th>
              <th className="text-left px-4 py-2 font-medium">Status</th>
              <th className="text-left px-4 py-2 font-medium">Last login</th>
              <th className="text-left px-4 py-2 font-medium">Joined</th>
              <th className="text-right px-4 py-2 font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map(a => {
              const isSelf = a.id === currentUserId;
              const isMine = manageable.has(a.id);
              const isDisabled = !!a.disabledAt;
              const canManage = !isSelf && isMine;
              const reason = isSelf
                ? 'You cannot change your own status'
                : !isMine
                  ? 'Only accounts in your invitation chain can be managed'
                  : '';

              return (
                <tr key={a.id} className="border-t border-gray-100">
                  <td className="px-4 py-2 text-gray-900">{a.name}</td>
                  <td className="px-4 py-2 text-gray-600">
                    {a.email}
                    {isSelf && <span className="ml-2 text-xs text-gray-400">(you)</span>}
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                        isDisabled
                          ? 'bg-gray-200 text-gray-600'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {isDisabled ? 'Disabled' : 'Active'}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-gray-500">{fmt(a.lastLoginAt)}</td>
                  <td className="px-4 py-2 text-gray-500">{fmt(a.createdAt)}</td>
                  <td className="px-4 py-2 text-right">
                    <button
                      type="button"
                      disabled={!canManage || busyId === a.id}
                      onClick={() => toggle(a)}
                      title={reason}
                      className={`text-xs font-medium rounded-md px-3 py-1 transition-colors ${
                        canManage
                          ? isDisabled
                            ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                          : 'bg-gray-50 text-gray-300 cursor-not-allowed'
                      } disabled:opacity-50`}
                    >
                      {busyId === a.id ? '…' : isDisabled ? 'Enable' : 'Disable'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
