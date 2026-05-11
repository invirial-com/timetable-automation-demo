import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getTeamById } from '@/lib/db/queries/teams';
import { CategorySection } from '@/components/teams/category-section';
import { TeammateSection } from '@/components/teams/teammate-section';
import { TeamDetailHeader } from '@/components/teams/team-detail-header';

interface Props {
  params: Promise<{ teamId: string }>;
}

export default async function TeamDetailPage({ params }: Props) {
  const { teamId } = await params;
  const team = await getTeamById(teamId);

  if (!team) notFound();

  return (
    <div className="max-w-2xl">
      <Link
        href="/teams"
        className="text-sm text-gray-400 hover:text-gray-600 transition-colors mb-4 inline-block"
      >
        ← Teams
      </Link>

      <TeamDetailHeader team={team} />

      <div className="mt-8 space-y-8">
        <CategorySection teamId={team.id} categories={team.categories} />
        <TeammateSection teamId={team.id} teammates={team.teammates} />
      </div>
    </div>
  );
}
