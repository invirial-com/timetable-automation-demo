'use client';

import { Fragment, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

type Source = 'team_default' | 'custom' | 'jira_project';

const MAX_CATEGORY_NAME_LENGTH = 200;

interface Category {
  id: string;
  name: string;
  hours: number;
  isActive: boolean;
  source: Source;
  jiraIssueKey?: string | null;
  jiraIssueSummary?: string | null;
  jiraIssueUrl?: string | null;
}

interface ReportEditorProps {
  reportId: string;
  initialTotalHours: number;
  initialStatus: 'To Do' | 'Done';
  initialCategories: Category[];
}

function roundHours(n: number): number {
  return Math.round(n * 100) / 100;
}

// Auto-rebalance non-Jira active categories so the active sum stays at totalHours.
// editedId is the row the user just changed; its value is fixed. Jira rows are not
// rebalanced — if a Jira row was the edit target (override on), it still anchors
// the calculation as part of the "locked" side.
function rebalance(
  categories: Category[],
  editedId: string,
  totalHours: number
): Category[] {
  const edited = categories.find(c => c.id === editedId);
  if (!edited) return categories;

  const jiraActiveSum = categories
    .filter(c => c.isActive && c.source === 'jira_project')
    .reduce((s, c) => s + c.hours, 0);

  // Balancing pool = active non-Jira rows other than the edited one.
  const balancing = categories.filter(
    c => c.isActive && c.source !== 'jira_project' && c.id !== editedId
  );
  if (balancing.length === 0) return categories;

  // Target for the balancing pool: what remains after the locked side and the edited value.
  // If edited is Jira (override on), jiraActiveSum already includes its new value.
  let target =
    edited.source === 'jira_project'
      ? totalHours - jiraActiveSum
      : totalHours - jiraActiveSum - edited.hours;
  target = Math.max(0, roundHours(target));

  // Distribute `target` across the balancing pool in WHOLE hours, concentrating the
  // single fractional remainder on one category — mirrors the LLM distribute route
  // so an edit/toggle produces clean whole-hour rows with at most one decimal row,
  // instead of scattering decimals proportionally across every row.
  const currentSum = balancing.reduce((s, c) => s + c.hours, 0);
  const pool = balancing.map(c => ({ id: c.id, hours: 0 }));
  const wholeTarget = Math.floor(roundHours(target));

  if (currentSum > 0.005) {
    const scale = wholeTarget / currentSum;
    balancing.forEach((c, i) => {
      pool[i].hours = Math.max(0, Math.floor(c.hours * scale));
    });
  } else {
    const base = Math.floor(wholeTarget / balancing.length);
    pool.forEach(p => { p.hours = base; });
  }

  // Largest-first so leftover whole hours go to the biggest rows and the single
  // fractional remainder lands on the largest category.
  pool.sort((a, b) => b.hours - a.hours);
  let remainder = roundHours(target - pool.reduce((s, p) => s + p.hours, 0));
  let i = 0;
  while (remainder >= 1 - 0.005 && pool.length > 0) {
    pool[i % pool.length].hours += 1;
    remainder = roundHours(remainder - 1);
    i++;
  }
  if (remainder > 0.005 && pool.length > 0) {
    pool[0].hours = roundHours(pool[0].hours + remainder);
  }

  const newValues = new Map(pool.map(p => [p.id, p.hours]));
  return categories.map(c => (newValues.has(c.id) ? { ...c, hours: newValues.get(c.id)! } : c));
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
  const [addCustomError, setAddCustomError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveLabel, setSaveLabel] = useState<'Save' | 'Saved!' | 'Saving…'>('Save');
  const [jiraLoading, setJiraLoading] = useState(false);
  const [jiraMessage, setJiraMessage] = useState<{ kind: 'info' | 'warn' | 'error'; text: string } | null>(null);
  const [distLoading, setDistLoading] = useState(false);
  const [distMessage, setDistMessage] = useState<{ kind: 'info' | 'warn' | 'error'; text: string } | null>(null);
  const [confirmRerunOpen, setConfirmRerunOpen] = useState(false);
  const [overriddenJira, setOverriddenJira] = useState<Set<string>>(new Set());
  const [expandedJiraProjects, setExpandedJiraProjects] = useState<Set<string>>(new Set());
  const [dirty, setDirty] = useState(false);
  const [showSourceInPdf, setShowSourceInPdf] = useState(false);
  const router = useRouter();

  const jiraActiveHours = roundHours(
    categories.filter(c => c.source === 'jira_project' && c.isActive).reduce((s, c) => s + c.hours, 0)
  );
  const hasDistributedNonJira = categories.some(c => c.source !== 'jira_project' && c.hours > 0);
  const hasActiveNonJira = categories.some(c => c.source !== 'jira_project' && c.isActive);

  const activeSum = roundHours(
    categories.filter(c => c.isActive).reduce((sum, c) => sum + (c.hours || 0), 0)
  );
  const remaining = roundHours(totalHours - activeSum);
  const balanced = Math.abs(remaining) <= 0.005;
  const jiraOverTotal = jiraActiveHours > totalHours + 0.005;
  const canSave = !saving && balanced && !jiraOverTotal;

  // Render order: Jira projects first (grouped by project code = cat.name), with
  // issues sorted by issue key inside each group; then non-Jira rows (team_default
  // + custom) alphabetically by name.
  const jiraIssues = categories.filter(c => c.source === 'jira_project');
  const jiraProjectGroups = (() => {
    const byCode = new Map<string, Category[]>();
    for (const issue of jiraIssues) {
      const list = byCode.get(issue.name) ?? [];
      list.push(issue);
      byCode.set(issue.name, list);
    }
    return Array.from(byCode.entries())
      .map(([code, issues]) => ({
        code,
        issues: issues.sort((a, b) =>
          (a.jiraIssueKey ?? '').localeCompare(b.jiraIssueKey ?? '')
        ),
        activeTotal: roundHours(
          issues.filter(i => i.isActive).reduce((s, i) => s + i.hours, 0)
        ),
      }))
      .sort((a, b) => a.code.localeCompare(b.code));
  })();
  const nonJiraSorted = categories
    .filter(c => c.source !== 'jira_project')
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

  function toggleJiraProject(code: string) {
    setExpandedJiraProjects(prev => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  function setHours(id: string, raw: string) {
    const parsed = parseFloat(raw);
    const hours = Number.isFinite(parsed) ? Math.max(0, roundHours(parsed)) : 0;
    setCategories(prev => {
      const next = prev.map(c => (c.id === id ? { ...c, hours } : c));
      return rebalance(next, id, totalHours);
    });
    setDirty(true);
  }

  function toggleActive(id: string) {
    setCategories(prev => {
      const target = prev.find(c => c.id === id);
      if (!target) return prev;
      const becomingInactive = target.isActive;
      const isJira = target.source === 'jira_project';

      if (becomingInactive) {
        // Deactivate: zero non-Jira rows so a disabled category carries no leftover
        // hours; Jira rows keep their hours (pulled from Jira, restore when re-enabled).
        // Then rebalance the remaining active non-Jira rows up to absorb the freed slot.
        const next = prev.map(c =>
          c.id === id ? { ...c, isActive: false, hours: isJira ? c.hours : 0 } : c
        );
        return rebalance(next, id, totalHours);
      }

      // Activate: give the row a fair share of the non-Jira gap, then rebalance the
      // others down to fit. Without this, the re-enabled row sits at 0 and the user
      // would have to manually move hours or re-run distribute.
      const jiraActive = prev
        .filter(c => c.isActive && c.source === 'jira_project')
        .reduce((s, c) => s + c.hours, 0);
      const nonJiraGap = Math.max(0, roundHours(totalHours - jiraActive));
      const activeNonJiraCount =
        prev.filter(c => c.isActive && c.source !== 'jira_project').length + (isJira ? 0 : 1);
      const fairShare =
        !isJira && activeNonJiraCount > 0 ? roundHours(nonJiraGap / activeNonJiraCount) : target.hours;

      const next = prev.map(c =>
        c.id === id
          ? { ...c, isActive: true, hours: isJira ? c.hours : fairShare }
          : c
      );
      return rebalance(next, id, totalHours);
    });
    setDirty(true);
  }

  function toggleJiraOverride(id: string) {
    setOverriddenJira(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleDeleteCustom(id: string) {
    await fetch(`/api/reports/${reportId}/categories/${id}`, { method: 'DELETE' });
    setCategories(prev => prev.filter(c => c.id !== id));
  }

  async function handleAddCustom(e: React.FormEvent) {
    e.preventDefault();
    const name = newCatName.trim();
    if (!name) return;
    if (name.length > MAX_CATEGORY_NAME_LENGTH) {
      setAddCustomError(
        `Category name must be ${MAX_CATEGORY_NAME_LENGTH} characters or fewer.`
      );
      return;
    }
    setAddCustomError(null);
    const res = await fetch(`/api/reports/${reportId}/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAddCustomError(data.error ?? 'Failed to add category.');
      return;
    }
    setCategories(prev => [...prev, data]);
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
      const jiraRows: Category[] = data.issues.map((p: { id: string; name: string; hours: number; isActive: boolean; source: Source; jiraIssueKey: string | null; jiraIssueSummary: string | null; jiraIssueUrl: string | null }) => ({
        id: p.id,
        name: p.name,
        hours: Number(p.hours),
        isActive: p.isActive,
        source: 'jira_project' as const,
        jiraIssueKey: p.jiraIssueKey,
        jiraIssueSummary: p.jiraIssueSummary,
        jiraIssueUrl: p.jiraIssueUrl,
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
        // Show a transient "pulling + distributing" status while the auto-distribute runs.
        // On success we collapse both into a single merged banner; on failure we keep
        // the Jira context and surface the distribute error separately.
        const issueLabel = `${jiraRows.length} issue${jiraRows.length === 1 ? '' : 's'}`;
        setJiraMessage({
          kind: 'info',
          text: `Pulled ${data.jiraHours}h from Jira across ${issueLabel}. Distributing the remaining ${data.gap}h…`,
        });
        // Spec section 3: distribution auto-runs after Jira if Jira returned non-zero
        const distResult = await runDistribute({ silent: true });
        if (distResult.ok) {
          setJiraMessage(null);
          setDistMessage({
            kind: 'info',
            text: `Pulled ${data.jiraHours}h from Jira across ${issueLabel}; distributed remaining ${distResult.gapHours}h across ${distResult.activeCount} categories.`,
          });
        }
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

  type DistributeResult =
    | { ok: true; gapHours: number; activeCount: number }
    | { ok: false };

  async function runDistribute({ silent = false } = {}): Promise<DistributeResult> {
    setDistLoading(true);
    if (!silent) setDistMessage(null);
    try {
      // Sync the latest UI state to the server before distributing. Without this,
      // the route would read stale rows from the DB and ignore unsaved toggles
      // (e.g. user just deactivated a category — distribute would still fill it).
      // Order matters: categories first so totalHours' status recompute sees the
      // latest sums, then totalHours so the gap calc uses the current value.
      await fetch(`/api/reports/${reportId}/categories`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categories: categories.map(c => ({ id: c.id, hours: c.hours, isActive: c.isActive })),
        }),
      });
      await fetch(`/api/reports/${reportId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ totalHours }),
      });
      const res = await fetch(`/api/reports/${reportId}/distribute`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setDistMessage({ kind: 'error', text: data.error ?? 'Distribution failed' });
        return { ok: false };
      }
      const updated: Category[] = data.categories.map((c: { id: string; name: string; hours: number; isActive: boolean; source: Source; jiraIssueKey?: string | null; jiraIssueSummary?: string | null; jiraIssueUrl?: string | null }) => ({
        id: c.id,
        name: c.name,
        hours: Number(c.hours),
        isActive: c.isActive,
        source: c.source,
        jiraIssueKey: c.jiraIssueKey ?? null,
        jiraIssueSummary: c.jiraIssueSummary ?? null,
        jiraIssueUrl: c.jiraIssueUrl ?? null,
      }));
      setCategories(updated);
      const activeCount = updated.filter(c => c.source !== 'jira_project' && c.isActive).length;
      setDistMessage({
        kind: 'info',
        text: `Distributed ${data.gapHours}h across ${activeCount} active categories.`,
      });
      return { ok: true, gapHours: data.gapHours, activeCount };
    } catch (err) {
      setDistMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Distribution failed',
      });
      return { ok: false };
    } finally {
      setDistLoading(false);
    }
  }

  function commitTotalEdit() {
    const raw = parseFloat(tempTotal);
    const parsed = Number.isFinite(raw)
      ? Math.max(1, Math.round(raw * 100) / 100)
      : totalHours;
    if (parsed !== totalHours) setDirty(true);
    setTotalHours(parsed);
    setEditingTotal(false);
  }

  async function handleSave() {
    setSaving(true);
    setSaveLabel('Saving…');

    // Write categories first so the server-side status recompute sees the latest sums.
    await fetch(`/api/reports/${reportId}/categories`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categories: categories.map(c => ({ id: c.id, hours: c.hours, isActive: c.isActive })),
      }),
    });
    const res = await fetch(`/api/reports/${reportId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ totalHours }),
    });
    const updated = await res.json();
    setStatus(updated.status);
    setDirty(false);
    setSaving(false);
    setSaveLabel('Saved!');
    setTimeout(() => setSaveLabel('Save'), 2000);
    router.refresh();
  }

  const exportEnabled = status === 'Done' && !dirty && !saving;
  const exportDisabledReason = saving
    ? 'Saving…'
    : dirty
    ? 'Save your changes before exporting'
    : status !== 'Done'
    ? 'Report must be Done before exporting'
    : '';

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
                step={0.01}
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

      {/* Persistent Jira-over-total warning */}
      {jiraOverTotal && (
        <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Jira shows <strong>{jiraActiveHours}h</strong> logged, monthly total is <strong>{totalHours}h</strong>.
          Adjust monthly hours, override Jira values, or deactivate a Jira category to continue. Save is disabled until totals balance.
        </div>
      )}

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
            disabled={jiraLoading || distLoading || !hasActiveNonJira || jiraOverTotal}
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
            {jiraProjectGroups.map(group => {
              const expanded = expandedJiraProjects.has(group.code);
              const issueCount = group.issues.length;
              return (
                <Fragment key={`jira-${group.code}`}>
                  <tr className="transition-colors">
                    <td className="px-5 py-3">
                      <button
                        type="button"
                        onClick={() => toggleJiraProject(group.code)}
                        className="flex items-center gap-2 text-left text-gray-900 hover:text-gray-700"
                        aria-expanded={expanded}
                      >
                        <span className="inline-block w-3 text-xs text-gray-500">
                          {expanded ? '▾' : '▸'}
                        </span>
                        <span>{group.code}</span>
                        <span className="text-xs text-gray-500">
                          ({issueCount} issue{issueCount === 1 ? '' : 's'})
                        </span>
                      </button>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <span className="text-gray-900 font-mono">{group.activeTotal}</span>
                    </td>
                    <td className="px-4 py-3" />
                    <td className="pr-3" />
                  </tr>
                  {expanded &&
                    group.issues.map(cat => (
                      <tr
                        key={cat.id}
                        className={`transition-colors bg-gray-50/40 ${cat.isActive ? '' : 'opacity-60'}`}
                      >
                        <td className="px-5 py-2 pl-12">
                          <span className={cat.isActive ? 'text-gray-900' : 'text-gray-400 line-through'}>
                            {cat.jiraIssueKey ? (
                              cat.jiraIssueUrl ? (
                                <a
                                  href={cat.jiraIssueUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-gray-900 hover:text-blue-700 hover:underline"
                                >
                                  <span className="font-mono text-xs text-gray-500">{cat.jiraIssueKey}</span>
                                  <span className="ml-1.5">{cat.jiraIssueSummary}</span>
                                  <span className="ml-1 text-blue-500">↗</span>
                                </a>
                              ) : (
                                <>
                                  <span className="font-mono text-xs text-gray-500">{cat.jiraIssueKey}</span>
                                  <span className="ml-1.5">{cat.jiraIssueSummary}</span>
                                </>
                              )
                            ) : (
                              <span className="text-xs text-blue-500 font-medium">Jira</span>
                            )}
                          </span>
                        </td>
                        <td className="px-5 py-2 text-right">
                          {overriddenJira.has(cat.id) ? (
                            <input
                              type="number"
                              min={0}
                              step={0.01}
                              value={cat.hours}
                              disabled={!cat.isActive}
                              onChange={e => setHours(cat.id, e.target.value)}
                              className="w-20 text-right rounded-lg border border-gray-200 px-2 py-1 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-transparent disabled:border-transparent disabled:text-gray-400"
                            />
                          ) : (
                            <span className="text-gray-500 font-mono">{cat.hours}</span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-center">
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
                          <button
                            onClick={() => toggleJiraOverride(cat.id)}
                            className={`text-[10px] font-medium uppercase tracking-wide transition-colors ${
                              overriddenJira.has(cat.id)
                                ? 'text-amber-600 hover:text-amber-800'
                                : 'text-gray-400 hover:text-gray-600'
                            }`}
                            title={
                              overriddenJira.has(cat.id)
                                ? 'Lock — restore Jira-reported value handling'
                                : 'Override — manually edit this Jira value'
                            }
                          >
                            {overriddenJira.has(cat.id) ? 'Lock' : 'Override'}
                          </button>
                        </td>
                      </tr>
                    ))}
                </Fragment>
              );
            })}
            {nonJiraSorted.map(cat => (
              <tr
                key={cat.id}
                className={`transition-colors ${cat.isActive ? '' : 'bg-gray-50 opacity-60'}`}
              >
                <td className="px-5 py-3">
                  <span className={cat.isActive ? 'text-gray-900' : 'text-gray-400 line-through'}>
                    {cat.name}
                  </span>
                </td>
                <td className="px-5 py-3 text-right">
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={cat.hours}
                    disabled={!cat.isActive}
                    onChange={e => setHours(cat.id, e.target.value)}
                    className="w-20 text-right rounded-lg border border-gray-200 px-2 py-1 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-transparent disabled:border-transparent disabled:text-gray-400"
                  />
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
            <form onSubmit={handleAddCustom} className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <input
                  autoFocus
                  value={newCatName}
                  onChange={e => { setNewCatName(e.target.value); setAddCustomError(null); }}
                  maxLength={MAX_CATEGORY_NAME_LENGTH}
                  placeholder="Category name"
                  aria-invalid={!!addCustomError}
                  className={`flex-1 rounded-lg border px-3 py-1.5 text-sm focus:outline-none focus:ring-2 ${addCustomError ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-indigo-500'}`}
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
                  onClick={() => { setAddingCustom(false); setNewCatName(''); setAddCustomError(null); }}
                  className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200"
                >
                  Cancel
                </button>
              </div>
              <div className="flex items-center justify-between px-1">
                <span className="text-xs text-red-600">{addCustomError ?? ''}</span>
                <span className={`text-xs ${newCatName.length >= MAX_CATEGORY_NAME_LENGTH ? 'text-red-600' : 'text-gray-400'}`}>
                  {newCatName.length}/{MAX_CATEGORY_NAME_LENGTH}
                </span>
              </div>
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
          disabled={!canSave}
          title={
            !balanced
              ? `Sum must equal ${totalHours}h — currently ${activeSum}h`
              : jiraOverTotal
              ? 'Resolve Jira-over-total before saving'
              : ''
          }
          className="px-5 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {saveLabel}
        </button>
      </div>

      {/* Export section */}
      <div className="mt-8 pt-6 border-t border-gray-100">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-medium text-gray-700">Export</h3>
          {!exportEnabled && exportDisabledReason && (
            <span className="text-xs text-gray-400">{exportDisabledReason}</span>
          )}
        </div>
        <div className="flex items-center gap-4">
          {exportEnabled ? (
            <a
              href={`/api/reports/${reportId}/export/pdf${showSourceInPdf ? '?showSource=1' : ''}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Download PDF
            </a>
          ) : (
            <button
              disabled
              title={exportDisabledReason}
              className="px-3 py-1.5 text-xs font-medium text-gray-400 bg-white border border-gray-200 rounded-lg cursor-not-allowed"
            >
              Download PDF
            </button>
          )}
          <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showSourceInPdf}
              onChange={e => setShowSourceInPdf(e.target.checked)}
              className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
            />
            Include Source column
          </label>
        </div>
      </div>
    </div>
  );
}
