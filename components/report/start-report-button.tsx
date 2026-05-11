'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface StartReportButtonProps {
  teammateId: string;
  month: string;
}

export function StartReportButton({ teammateId, month }: StartReportButtonProps) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleStart() {
    setLoading(true);
    await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teammateId, month }),
    });
    router.refresh();
  }

  return (
    <div className="mt-8 text-center py-16 bg-white rounded-xl border border-gray-200">
      <p className="text-sm text-gray-500 mb-4">No report started for this month yet.</p>
      <button
        onClick={handleStart}
        disabled={loading}
        className="px-5 py-2.5 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
      >
        {loading ? 'Creating…' : 'Start Report'}
      </button>
    </div>
  );
}
