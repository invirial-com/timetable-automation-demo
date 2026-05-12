'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { TeamFormModal } from './team-form-modal';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface Team {
  id: string;
  name: string;
  deletedAt: Date | null;
  teammateCount: number;
}

interface TeamListProps {
  teams: Team[];
}

export function TeamList({ teams }: TeamListProps) {
  const [modal, setModal] = useState<'create' | { id: string; name: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
  const router = useRouter();

  const activeTeams = teams.filter(t => !t.deletedAt);
  const deletedTeams = teams.filter(t => t.deletedAt);
  const visibleTeams = showDeleted ? teams : activeTeams;

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    await fetch(`/api/teams/${deleteTarget.id}`, { method: 'DELETE' });
    setDeleteTarget(null);
    setDeleting(false);
    router.refresh();
  }

  async function handleRestore(teamId: string) {
    await fetch(`/api/teams/${teamId}/restore`, { method: 'POST' });
    router.refresh();
  }

  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Teams</h1>
          <p className="mt-1 text-sm text-gray-500">Manage teams and their categories</p>
        </div>
        <div className="flex items-center gap-4">
          {deletedTeams.length > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showDeleted}
                onChange={e => setShowDeleted(e.target.checked)}
                className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
              />
              Show deleted ({deletedTeams.length})
            </label>
          )}
          <button
            onClick={() => setModal('create')}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors"
          >
            New Team
          </button>
        </div>
      </div>

      {visibleTeams.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-sm">No teams yet. Create one to get started.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
          {visibleTeams.map(team => (
            <div
              key={team.id}
              className={`flex items-center px-5 py-4 gap-4 ${team.deletedAt ? 'bg-gray-50' : ''}`}
            >
              {team.deletedAt ? (
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-gray-400 line-through">{team.name}</p>
                    <span className="px-1.5 py-0.5 text-xs text-gray-500 bg-gray-200 rounded font-medium">
                      Deleted
                    </span>
                  </div>
                  <p className="text-sm text-gray-400 mt-0.5">
                    {team.teammateCount} {team.teammateCount === 1 ? 'teammate' : 'teammates'}
                  </p>
                </div>
              ) : (
                <Link href={`/teams/${team.id}`} className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 hover:text-indigo-600 transition-colors">
                    {team.name}
                  </p>
                  <p className="text-sm text-gray-400 mt-0.5">
                    {team.teammateCount} {team.teammateCount === 1 ? 'teammate' : 'teammates'}
                  </p>
                </Link>
              )}
              <div className="flex gap-2 flex-shrink-0">
                {team.deletedAt ? (
                  <button
                    onClick={() => handleRestore(team.id)}
                    className="px-3 py-1.5 text-xs font-medium text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors"
                  >
                    Restore
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => setModal({ id: team.id, name: team.name })}
                      className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => setDeleteTarget(team)}
                      className="px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <TeamFormModal
        open={modal !== null}
        onClose={() => setModal(null)}
        team={modal !== 'create' && modal !== null ? modal : undefined}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete team"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? This cannot be undone.`}
        confirmLabel={deleting ? 'Deleting…' : 'Delete'}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        danger
      />
    </>
  );
}
