'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

type Source = 'team_default' | 'custom' | 'jira_project';

interface Category {
  id: string;
  name: string;
  hours: number;
  isActive: boolean;
  source: Source;
}

interface ReportEditorProps {
  reportId: string;
  initialTotalHours: number;
  initialStatus: 'To Do' | 'Done';
  initialCategories: Category[];
}

function StatusBadge({ status }: { status: 'To Do' | 'Done' }) {
  return status === 'Done' ? (
    <span className="px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 rounded-full">
      Done
    </span>
  ) : (
    <span className="px-2.5 py-1 text-xs font-medium text-amber-700 bg-amber-50 rounded-full">
      To Do
    </span>
  );
}

export function ReportEditor({
  reportId,
  initialTotalHours,
  initialStatus,
  initialCategories,
}: ReportEditorProps) {
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [totalHours, setTotalHours] = useState(initialTotalHours);
  const [editingTotal, setEditingTotal] = useState(false);
  const [tempTotal, setTempTotal] = useState(String(initialTotalHours));
  const [status, setStatus] = useState(initialStatus);
  const [addingCustom, setAddingCustom] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveLabel, setSaveLabel] = useState<'Save' | 'Saved!' | 'Saving…'>('Save');
  const [jiraLoading, setJiraLoading] = useState(false);
  const [jiraMessage, setJiraMessage] = useState<{ kind: 'info' | 'warn' | 'error'; text: string } | null>(null);
  const [distLoading, setDistLoading] = useState(false);
  const [distMessage, setDistMessage] = useState<{ kind: 'info' | 'warn' | 'error'; text: string } | null>(null);
  const [confirmRerunOpen, setConfirmRerunOpen] = useState(false);
  const router = useRouter();

  const hasJira = categories.some(c => c.source === 'jira_project');
  const jiraHours = Math.round(
    categories.filter(c => c.source === 'jira_project').reduce((s, c) => s + c.hours, 0) * 10
  ) / 10;
  const hasDistributedNonJira = categories.some(c => c.source !== 'jira_project' && c.hours > 0);
  const hasActiveNonJira = categories.some(c => c.source !== 'jira_project' && c.isActive);

  const activeSumRaw = categories.filter(c => c.isActive).reduce((sum, c) => sum + (c.hours || 0), 0);
  const activeSum = Math.round(activeSumRaw * 10) / 10;
  const remaining = Math.round((totalHours - activeSum) * 10) / 10;

  function setHours(id: string, raw: string) {
    const parsed = parseFloat(raw);
    const hours = Number.isFinite(parsed) ? Math.max(0, Math.round(parsed * 10) / 10) : 0;
    setCategories(prev => prev.map(c => (c.id === id ? { ...c, hours } : c)));
  }

  function toggleActive(id: string) {
    setCategories(prev => prev.map(c => (c.id === id ? { ...c, isActive: !c.isActive } : c)));
  }

  async function handleDeleteCustom(id: string) {
    await fetch(`/api/reports/${reportId}/categories/${id}`, { method: 'DELETE' });
    setCategories(prev => prev.filter(c => c.id !== id));
  }

  async function handleAddCustom(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const res = await fetch(`/api/reports/${reportId}/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newCatName.trim() }),
    });
    const cat = await res.json();
    setCategories(prev => [...prev, cat]);
    setNewCatName('');
    setAddingCustom(false);
  }

  async function handleFetchJira() {
    setJiraLoading(true);
    setJiraMessage(null);
    setDistMessage(null);
    try {
      const res = await fetch(`/api/reports/${reportId}/jira`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setJiraMessage({ kind: 'error', text: data.error ?? 'Failed to fetch Jira hours' });
        return;
      }
      const jiraRows: Category[] = data.projects.map((p: { id: string; name: string; hours: number; isActive: boolean; source: Source }) => ({
        id: p.id,
        name: p.name,
        hours: Number(p.hours),
        isActive: p.isActive,
        source: 'jira_project' as const,
      }));
      setCategories(prev => [...prev.filter(c => c.source !== 'jira_project'), ...jiraRows]);

      if (data.jiraHours === 0) {
        setJiraMessage({
          kind: 'info',
          text: 'No Jira hours found for this teammate/month. Use "Generate distribution" to fill categories manually.',
        });
      } else if (data.overTotal) {
        setJiraMessage({
          kind: 'warn',
          text: `Jira shows ${data.jiraHours}h logged, monthly total is ${totalHours}h. Adjust monthly hours, override Jira values, or deactivate a Jira category to continue.`,
        });
      } else {
        setJiraMessage({
          kind: 'info',
          text: `Pulled ${data.jiraHours}h from Jira across ${jiraRows.length} project${jiraRows.length === 1 ? '' : 's'}. Distributing the remaining ${data.gap}h…`,
        });
        // Spec section 3: distribution auto-runs after Jira if Jira returned non-zero
        await runDistribute({ silent: true });
      }
    } catch (err) {
      setJiraMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to fetch Jira hours',
      });
    } finally {
      setJiraLoading(false);
    }
  }

  async function runDistribute({ silent = false } = {}) {
    setDistLoading(true);
    if (!silent) setDistMessage(null);
    try {
      const res = await fetch(`/api/reports/${reportId}/distribute`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setDistMessage({ kind: 'error', text: data.error ?? 'Distribution failed' });
        return;
      }
      const updated: Category[] = data.categories.map((c: { id: string; name: string; hours: number; isActive: boolean; source: Source }) => ({
        id: c.id,
        name: c.name,
        hours: Number(c.hours),
        isActive: c.isActive,
        source: c.source,
      }));
      setCategories(updated);
      setDistMessage({
        kind: 'info',
        text: `Distributed ${data.gapHours}h across ${updated.filter(c => c.source !== 'jira_project' && c.isActive).length} active categories.`,
      });
    } catch (err) {
      setDistMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Distribution failed',
      });
    } finally {
      setDistLoading(false);
    }
  }

  function commitTotalEdit() {
    const raw = parseFloat(tempTotal);
    const parsed = Number.isFinite(raw)
      ? Math.max(1, Math.round(raw * 10) / 10)
      : totalHours;
    setTotalHours(parsed);
    setEditingTotal(false);
  }

  async function handleSave() {
    setSaving(true);
    setSaveLabel('Saving…');

    const newStatus: 'To Do' | 'Done' = remaining === 0 ? 'Done' : 'To Do';

    await Promise.all([
      fetch(`/api/reports/${reportId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ totalHours, status: newStatus }),
      }),
      fetch(`/api/reports/${reportId}/categories`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categories: categories.map(c => ({ id: c.id, hours: c.hours, isActive: c.isActive })),
        }),
      }),
    ]);

    setStatus(newStatus);
    setSaving(false);
    setSaveLabel('Saved!');
    setTimeout(() => setSaveLabel('Save'), 2000);
    router.refresh();
  }

  return (
    <div>
      {/* Monthly hours + status row */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-500">Monthly hours:</span>
          {editingTotal ? (
            <form
              onSubmit={e => { e.preventDefault(); commitTotalEdit(); }}
              className="flex items-center gap-2"
            >
              <input
                type="number"
                min={1}
                step={0.1}
                value={tempTotal}
                onChange={e => setTempTotal(e.target.value)}
                onBlur={commitTotalEdit}
                autoFocus
                className="w-20 rounded-lg border border-indigo-400 px-2 py-1 text-sm text-center focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button type="submit" className="text-xs text-indigo-600 font-medium">Done</button>
            </form>
          ) : (
            <button
              onClick={() => { setTempTotal(String(totalHours)); setEditingTotal(true); }}
              className="text-sm font-semibold text-gray-900 hover:text-indigo-600 underline decoration-dashed underline-offset-2 transition-colors"
            >
              {totalHours} hrs
            </button>
          )}
        </div>
        <StatusBadge status={status} />
      </div>

      {/* Action row */}
      <div className="flex items-center gap-2 mb-4">
        <button
          onClick={handleFetchJira}
          disabled={jiraLoading || distLoading}
          className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
        >
          {jiraLoading ? 'Fetching…' : 'Fetch Jira hours'}
        </button>
        {hasDistributedNonJira ? (
          <button
            onClick={() => setConfirmRerunOpen(true)}
            disabled={jiraLoading || distLoading || !hasActiveNonJira}
            className="px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 disabled:opacity-50 transition-colors"
          >
            {distLoading ? 'Distributing…' : 'Re-run distribution'}
          </button>
        ) : (
          <button
            onClick={() => runDistribute()}
            disabled={jiraLoading || distLoading || !hasActiveNonJira || jiraHours > totalHours}
            className="px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 disabled:opacity-50 transition-colors"
          >
            {distLoading ? 'Distributing…' : 'Generate distribution'}
          </button>
        )}
      </div>

      {/* Jira message banner */}
      {jiraMessage && (
        <div
          className={`mb-3 rounded-lg border px-4 py-3 text-sm ${
            jiraMessage.kind === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : jiraMessage.kind === 'warn'
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-blue-200 bg-blue-50 text-blue-700'
          }`}
        >
          {jiraMessage.text}
        </div>
      )}

      {/* Distribution message banner */}
      {distMessage && (
        <div
          className={`mb-4 rounded-lg border px-4 py-3 text-sm ${
            distMessage.kind === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span>{distMessage.text}</span>
            {distMessage.kind === 'error' && (
              <button
                onClick={() => runDistribute()}
                disabled={distLoading}
                className="text-xs font-medium text-red-700 underline hover:text-red-900 disabled:opacity-50"
              >
                Retry
              </button>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmRerunOpen}
        title="Re-run distribution?"
        message="This will overwrite the current hours for non-Jira categories. Jira-derived hours are not affected."
        confirmLabel="Re-run"
        onConfirm={() => { setConfirmRerunOpen(false); runDistribute(); }}
        onCancel={() => setConfirmRerunOpen(false)}
      />

      {/* Categories table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50">
              <th className="text-left px-5 py-3 font-medium text-gray-500">Category</th>
              <th className="text-right px-5 py-3 font-medium text-gray-500 w-28">Hours</th>
              <th className="text-center px-4 py-3 font-medium text-gray-500 w-20">Active</th>
              <th className="w-12" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {categories.map(cat => (
              <tr
                key={cat.id}
                className={`transition-colors ${cat.isActive ? '' : 'bg-gray-50 opacity-60'}`}
              >
                <td className="px-5 py-3">
                  <span className={cat.isActive ? 'text-gray-900' : 'text-gray-400 line-through'}>
                    {cat.name}
                  </span>
                  {cat.source === 'jira_project' && (
                    <span className="ml-2 text-xs text-blue-500 font-medium">Jira</span>
                  )}
                </td>
                <td className="px-5 py-3 text-right">
                  {cat.source === 'jira_project' ? (
                    <span className="text-gray-500 font-mono">{cat.hours}</span>
                  ) : (
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={cat.hours}
                      disabled={!cat.isActive}
                      onChange={e => setHours(cat.id, e.target.value)}
                      className="w-20 text-right rounded-lg border border-gray-200 px-2 py-1 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-transparent disabled:border-transparent disabled:text-gray-400"
                    />
                  )}
                </td>
                <td className="px-4 py-3 text-center">
                  <button
                    onClick={() => toggleActive(cat.id)}
                    className={`w-8 h-4 rounded-full transition-colors relative ${
                      cat.isActive ? 'bg-indigo-600' : 'bg-gray-300'
                    }`}
                    aria-label={cat.isActive ? 'Deactivate' : 'Activate'}
                  >
                    <span
                      className={`absolute top-0.5 w-3 h-3 bg-white rounded-full shadow transition-transform ${
                        cat.isActive ? 'left-4.5 translate-x-0' : 'left-0.5'
                      }`}
                    />
                  </button>
                </td>
                <td className="pr-3 text-center">
                  {cat.source === 'custom' && (
                    <button
                      onClick={() => handleDeleteCustom(cat.id)}
                      className="text-gray-300 hover:text-red-400 transition-colors text-base leading-none"
                      aria-label="Remove"
                    >
                      ×
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Add custom category */}
        <div className="px-5 py-3 border-t border-gray-100">
          {addingCustom ? (
            <form onSubmit={handleAddCustom} className="flex items-center gap-2">
              <input
                autoFocus
                value={newCatName}
                onChange={e => setNewCatName(e.target.value)}
                placeholder="Category name"
                className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                disabled={!newCatName.trim()}
                className="px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => { setAddingCustom(false); setNewCatName(''); }}
                className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200"
              >
                Cancel
              </button>
            </form>
          ) : (
            <button
              onClick={() => setAddingCustom(true)}
              className="text-sm text-indigo-600 hover:text-indigo-800 font-medium transition-colors"
            >
              + Add custom category
            </button>
          )}
        </div>
      </div>

      {/* Footer: totals + save */}
      <div className="flex items-center justify-between">
        <div className="text-sm">
          <span className="text-gray-500">Total: </span>
          <span className={`font-semibold ${remaining === 0 ? 'text-emerald-600' : remaining < 0 ? 'text-red-600' : 'text-gray-900'}`}>
            {activeSum}
          </span>
          <span className="text-gray-400"> / {totalHours} hrs</span>
          {remaining !== 0 && (
            <span className={`ml-2 text-xs ${remaining < 0 ? 'text-red-500' : 'text-amber-500'}`}>
              {remaining > 0 ? `${remaining} remaining` : `${Math.abs(remaining)} over`}
            </span>
          )}
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="px-5 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
        >
          {saveLabel}
        </button>
      </div>
    </div>
  );
}
