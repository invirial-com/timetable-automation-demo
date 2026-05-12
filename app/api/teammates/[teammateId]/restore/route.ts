import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { restoreTeammate } from '@/lib/db/queries/teammates';

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ teammateId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { teammateId } = await params;
  const teammate = await restoreTeammate(teammateId);
  if (!teammate) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(teammate);
}
