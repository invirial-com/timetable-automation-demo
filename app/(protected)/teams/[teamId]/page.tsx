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
    <div className="h-full flex flex-col">
      <Link
        href="/teams"
        className="text-sm text-gray-400 hover:text-gray-600 transition-colors mb-4 inline-block"
      >
        ← Teams
      </Link>

      <TeamDetailHeader team={team} />

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch flex-1 min-h-0">
        <TeammateSection teamId={team.id} teammates={team.teammates} />
        <CategorySection teamId={team.id} categories={team.categories} />
      </div>
    </div>
  );
}
