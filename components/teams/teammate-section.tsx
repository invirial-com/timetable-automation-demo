'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { TeammateFormModal } from './teammate-form-modal';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface Teammate {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  isActive: boolean;
  deletedAt: Date | null;
}

interface TeammateSectionProps {
  teamId: string;
  teammates: Teammate[];
}

export function TeammateSection({ teamId, teammates }: TeammateSectionProps) {
  const [modal, setModal] = useState<'create' | Teammate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Teammate | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const router = useRouter();

  const activeTeammates = teammates.filter(t => !t.deletedAt);
  const deletedTeammates = teammates.filter(t => t.deletedAt);
  const visibleTeammates = showDeleted ? teammates : activeTeammates;

  async function toggleActive(teammate: Teammate) {
    await fetch(`/api/teammates/${teammate.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !teammate.isActive }),
    });
    router.refresh();
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    await fetch(`/api/teammates/${deleteTarget.id}`, { method: 'DELETE' });
    setDeleteTarget(null);
    router.refresh();
  }

  async function handleRestore(teammateId: string) {
    await fetch(`/api/teammates/${teammateId}/restore`, { method: 'POST' });
    router.refresh();
  }

  return (
    <section className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-base font-semibold text-gray-900">Teammates</h2>
        <div className="flex items-center gap-4">
          {deletedTeammates.length > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showDeleted}
                onChange={e => setShowDeleted(e.target.checked)}
                className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
              />
              Show deleted ({deletedTeammates.length})
            </label>
          )}
          <button
            onClick={() => setModal('create')}
            className="text-sm text-indigo-600 hover:text-indigo-800 font-medium transition-colors"
          >
            + Add
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 flex-1 min-h-0 overflow-y-auto divide-y divide-gray-100">
        {visibleTeammates.map(tm => (
          <div
            key={tm.id}
            className={`flex items-center px-4 py-3 gap-3 ${tm.deletedAt ? 'bg-gray-50' : ''}`}
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className={`text-sm font-medium ${tm.deletedAt ? 'text-gray-400 line-through' : 'text-gray-800'}`}>
                  {tm.firstName} {tm.lastName}
                </span>
                {tm.deletedAt ? (
                  <span className="px-1.5 py-0.5 text-xs text-gray-500 bg-gray-200 rounded font-medium">
                    Deleted
                  </span>
                ) : (
                  !tm.isActive && (
                    <span className="px-1.5 py-0.5 text-xs text-amber-700 bg-amber-50 rounded font-medium">
                      Inactive
                    </span>
                  )
                )}
              </div>
              <p className="text-xs text-gray-400 mt-0.5 truncate">{tm.email}</p>
            </div>
            <div className="flex gap-1.5 flex-shrink-0">
              {tm.deletedAt ? (
                <button
                  onClick={() => handleRestore(tm.id)}
                  className="px-2.5 py-1 text-xs text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-md transition-colors"
                >
                  Restore
                </button>
              ) : (
                <>
                  <button
                    onClick={() => setModal(tm)}
                    className="px-2.5 py-1 text-xs text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => toggleActive(tm)}
                    className="px-2.5 py-1 text-xs text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors"
                  >
                    {tm.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    onClick={() => setDeleteTarget(tm)}
                    className="px-2.5 py-1 text-xs text-red-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
          </div>
        ))}

        {visibleTeammates.length === 0 && (
          <div className="px-4 py-6 text-center text-sm text-gray-400">
            No teammates yet.
          </div>
        )}
      </div>

      <TeammateFormModal
        open={modal !== null}
        onClose={() => setModal(null)}
        teamId={teamId}
        teammate={modal !== 'create' && modal !== null ? modal : undefined}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete teammate"
        message={`Delete ${deleteTarget?.firstName} ${deleteTarget?.lastName}? Their historical reports will be preserved.`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        danger
      />
    </section>
  );
}
