'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Modal } from '@/components/ui/modal';

interface ConflictInfo {
  teamId: string;
  teamName: string | null;
  firstName: string;
  lastName: string;
}

interface Teammate {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

interface TeammateFormModalProps {
  open: boolean;
  onClose: () => void;
  teamId: string;
  teammate?: Teammate;
}

export function TeammateFormModal({ open, onClose, teamId, teammate }: TeammateFormModalProps) {
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState<ConflictInfo | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (open) {
      setForm({
        firstName: teammate?.firstName ?? '',
        lastName: teammate?.lastName ?? '',
        email: teammate?.email ?? '',
      });
      setError('');
      setConflict(null);
    }
  }, [open, teammate]);

  function set(field: string, value: string) {
    setForm(prev => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setConflict(null);

    const url = teammate ? `/api/teammates/${teammate.id}` : `/api/teams/${teamId}/teammates`;
    const method = teammate ? 'PATCH' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || 'Something went wrong.');
      if (body.code === 'email_conflict' && body.conflict) {
        setConflict(body.conflict as ConflictInfo);
      }
      setLoading(false);
      return;
    }

    router.refresh();
    onClose();
    setLoading(false);
  }

  return (
    <Modal
      open={open}
      title={teammate ? 'Edit Teammate' : 'Add Teammate'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">First name</label>
            <input
              type="text"
              value={form.firstName}
              onChange={e => set('firstName', e.target.value)}
              required
              autoFocus
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Last name</label>
            <input
              type="text"
              value={form.lastName}
              onChange={e => set('lastName', e.target.value)}
              required
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
          <input
            type="email"
            value={form.email}
            onChange={e => set('email', e.target.value)}
            required
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        {error && (
          <div className="text-sm text-red-600">
            <p>{error}</p>
            {conflict && (
              <p className="mt-1 text-red-700">
                {conflict.firstName} {conflict.lastName} is on team{' '}
                <span className="font-semibold">{conflict.teamName ?? 'Unknown'}</span>.{' '}
                <Link
                  href={`/teams/${conflict.teamId}`}
                  className="underline hover:no-underline"
                  onClick={onClose}
                >
                  Open team
                </Link>
              </p>
            )}
          </div>
        )}
        <div className="flex justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Saving…' : teammate ? 'Save' : 'Add'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
