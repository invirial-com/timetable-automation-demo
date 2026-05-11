'use client';

import { useState } from 'react';
import { TeamFormModal } from './team-form-modal';

interface TeamDetailHeaderProps {
  team: { id: string; name: string };
}

export function TeamDetailHeader({ team }: TeamDetailHeaderProps) {
  const [editOpen, setEditOpen] = useState(false);

  return (
    <div className="flex items-center gap-3">
      <h1 className="text-2xl font-bold text-gray-900">{team.name}</h1>
      <button
        onClick={() => setEditOpen(true)}
        className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
      >
        Edit
      </button>
      <TeamFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        team={team}
      />
    </div>
  );
}
