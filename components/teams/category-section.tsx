'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

const MAX_CATEGORY_NAME_LENGTH = 200;

interface Category {
  id: string;
  name: string;
  deletedAt: Date | null;
}

interface CategorySectionProps {
  teamId: string;
  categories: Category[];
}

export function CategorySection({ teamId, categories }: CategorySectionProps) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [loading, setLoading] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
  const router = useRouter();

  const activeCategories = categories.filter(c => !c.deletedAt);
  const deletedCategories = categories.filter(c => c.deletedAt);
  const visibleCategories = showDeleted ? categories : activeCategories;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if (name.length > MAX_CATEGORY_NAME_LENGTH) {
      setAddError(`Category name must be ${MAX_CATEGORY_NAME_LENGTH} characters or fewer.`);
      return;
    }
    setAddError(null);
    setLoading(true);
    const res = await fetch(`/api/teams/${teamId}/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setAddError(data.error ?? 'Failed to add category.');
      return;
    }
    setNewName('');
    setAdding(false);
    router.refresh();
  }

  async function handleEdit(categoryId: string) {
    const name = editName.trim();
    if (!name) return;
    if (name.length > MAX_CATEGORY_NAME_LENGTH) {
      setEditError(`Category name must be ${MAX_CATEGORY_NAME_LENGTH} characters or fewer.`);
      return;
    }
    setEditError(null);
    setLoading(true);
    const res = await fetch(`/api/teams/${teamId}/categories/${categoryId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setEditError(data.error ?? 'Failed to rename category.');
      return;
    }
    setEditingId(null);
    router.refresh();
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    await fetch(`/api/teams/${teamId}/categories/${deleteTarget.id}`, { method: 'DELETE' });
    setDeleteTarget(null);
    router.refresh();
  }

  async function handleRestore(categoryId: string) {
    await fetch(`/api/teams/${teamId}/categories/${categoryId}/restore`, { method: 'POST' });
    router.refresh();
  }

  return (
    <section className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-base font-semibold text-gray-900">Categories</h2>
        <div className="flex items-center gap-4">
          {deletedCategories.length > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showDeleted}
                onChange={e => setShowDeleted(e.target.checked)}
                className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
              />
              Show deleted ({deletedCategories.length})
            </label>
          )}
          {!adding && (
            <button
              onClick={() => setAdding(true)}
              className="text-sm text-indigo-600 hover:text-indigo-800 font-medium transition-colors"
            >
              + Add
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-gray-100">
        {visibleCategories.map(cat => (
          <div
            key={cat.id}
            className={`flex items-center px-4 py-3 gap-3 ${cat.deletedAt ? 'bg-gray-50' : ''}`}
          >
            {editingId === cat.id && !cat.deletedAt ? (
              <form
                onSubmit={e => { e.preventDefault(); handleEdit(cat.id); }}
                className="flex flex-1 flex-col gap-1"
              >
                <div className="flex gap-2">
                  <input
                    autoFocus
                    value={editName}
                    onChange={e => { setEditName(e.target.value); setEditError(null); }}
                    maxLength={MAX_CATEGORY_NAME_LENGTH}
                    aria-invalid={!!editError}
                    className={`flex-1 rounded-lg border px-2 py-1 text-sm focus:outline-none focus:ring-2 ${editError ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-indigo-500'}`}
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-3 py-1 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => { setEditingId(null); setEditError(null); }}
                    className="px-3 py-1 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200"
                  >
                    Cancel
                  </button>
                </div>
                {editError && <span className="px-1 text-xs text-red-600">{editError}</span>}
              </form>
            ) : (
              <>
                <span className={`flex-1 text-sm ${cat.deletedAt ? 'text-gray-400 line-through' : 'text-gray-800'}`}>
                  {cat.name}
                </span>
                {cat.deletedAt && (
                  <span className="px-1.5 py-0.5 text-xs text-gray-500 bg-gray-200 rounded font-medium">
                    Deleted
                  </span>
                )}
                <div className="flex gap-1.5">
                  {cat.deletedAt ? (
                    <button
                      onClick={() => handleRestore(cat.id)}
                      className="px-2.5 py-1 text-xs text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-md transition-colors"
                    >
                      Restore
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => { setEditingId(cat.id); setEditName(cat.name); }}
                        className="px-2.5 py-1 text-xs text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => setDeleteTarget(cat)}
                        className="px-2.5 py-1 text-xs text-red-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                      >
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
        </div>

        {adding && (
          <div className="px-4 py-3 border-t border-gray-100">
            <form onSubmit={handleAdd} className="flex flex-col gap-1">
              <div className="flex gap-2">
                <input
                  autoFocus
                  value={newName}
                  onChange={e => { setNewName(e.target.value); setAddError(null); }}
                  maxLength={MAX_CATEGORY_NAME_LENGTH}
                  placeholder="Category name"
                  aria-invalid={!!addError}
                  className={`flex-1 rounded-lg border px-2 py-1 text-sm focus:outline-none focus:ring-2 ${addError ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-indigo-500'}`}
                />
                <button
                  type="submit"
                  disabled={loading || !newName.trim()}
                  className="px-3 py-1 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => { setAdding(false); setNewName(''); setAddError(null); }}
                  className="px-3 py-1 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200"
                >
                  Cancel
                </button>
              </div>
              {addError && <span className="px-1 text-xs text-red-600">{addError}</span>}
            </form>
          </div>
        )}

        {visibleCategories.length === 0 && !adding && (
          <div className="px-4 py-6 text-center text-sm text-gray-400">
            No categories yet.
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete category"
        message={`Delete "${deleteTarget?.name}"? This will affect future reports for this team.`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        danger
      />
    </section>
  );
}
