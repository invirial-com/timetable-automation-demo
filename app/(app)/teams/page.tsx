import { getTeams } from '@/lib/db/queries/teams';
import { TeamList } from '@/components/teams/team-list';

export default async function TeamsPage() {
  const teams = await getTeams();

  return (
    <TeamList
      teams={teams.map(t => ({ ...t, teammateCount: Number(t.teammateCount) }))}
    />
  );
}
