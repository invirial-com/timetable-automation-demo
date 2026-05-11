'use client';

import { useRouter } from 'next/navigation';

interface MonthPickerProps {
  month: string; // YYYY-MM
}

function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split('-').map(Number);
  const date = new Date(year, m - 1 + delta);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function formatLabel(month: string): string {
  return new Date(`${month}-15`).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function MonthPicker({ month }: MonthPickerProps) {
  const router = useRouter();

  function go(newMonth: string) {
    router.push(`/dashboard?month=${newMonth}`);
  }

  return (
    <div className="flex items-center gap-1">
      <button
        onClick={() => go(shiftMonth(month, -1))}
        className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
        aria-label="Previous month"
      >
        ‹
      </button>
      <span className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg min-w-[130px] text-center">
        {formatLabel(month)}
      </span>
      <button
        onClick={() => go(shiftMonth(month, 1))}
        className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
        aria-label="Next month"
      >
        ›
      </button>
    </div>
  );
}
