import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getTeamById, updateTeam, softDeleteTeam } from '@/lib/db/queries/teams';
import { z } from 'zod';

const updateTeamSchema = z.object({
  name: z.string().min(1).max(100),
});

export async function GET(_req: Request, { params }: { params: Promise<{ teamId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { teamId } = await params;
  const team = await getTeamById(teamId);
  if (!team) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  return NextResponse.json(team);
}

export async function PATCH(req: Request, { params }: { params: Promise<{ teamId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { teamId } = await params;
  const body = await req.json();
  const parsed = updateTeamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
  }

  const team = await updateTeam(teamId, parsed.data.name);
  return NextResponse.json(team);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ teamId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { teamId } = await params;
  await softDeleteTeam(teamId);
  return new NextResponse(null, { status: 204 });
}
