import { getTeams } from '@/lib/db/queries/teams';
import { TeamList } from '@/components/teams/team-list';

export default async function TeamsPage() {
  const teams = await getTeams();

  return (
    <TeamList
      teams={teams.map(t => ({
        id: t.id,
        name: t.name,
        deletedAt: t.deletedAt,
        teammateCount: Number(t.teammateCount),
      }))}
    />
  );
}
