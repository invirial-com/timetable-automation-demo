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
}

interface TeammateSectionProps {
  teamId: string;
  teammates: Teammate[];
}

export function TeammateSection({ teamId, teammates }: TeammateSectionProps) {
  const [modal, setModal] = useState<'create' | Teammate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Teammate | null>(null);
  const router = useRouter();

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

  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-base font-semibold text-gray-900">Teammates</h2>
        <button
          onClick={() => setModal('create')}
          className="text-sm text-indigo-600 hover:text-indigo-800 font-medium transition-colors"
        >
          + Add
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
        {teammates.map(tm => (
          <div key={tm.id} className="flex items-center px-4 py-3 gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-gray-800">
                  {tm.firstName} {tm.lastName}
                </span>
                {!tm.isActive && (
                  <span className="px-1.5 py-0.5 text-xs text-amber-700 bg-amber-50 rounded font-medium">
                    Inactive
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-400 mt-0.5 truncate">{tm.email}</p>
            </div>
            <div className="flex gap-1.5 flex-shrink-0">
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
            </div>
          </div>
        ))}

        {teammates.length === 0 && (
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
