import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { updateTeammate, setTeammateActive, softDeleteTeammate } from '@/lib/db/queries/teammates';
import { z } from 'zod';

const updateTeammateSchema = z.object({
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  email: z.string().email().optional(),
  teamId: z.string().uuid().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ teammateId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { teammateId } = await params;
  const body = await req.json();
  const parsed = updateTeammateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
  }

  const { isActive, ...rest } = parsed.data;

  if (isActive !== undefined) {
    const teammate = await setTeammateActive(teammateId, isActive);
    return NextResponse.json(teammate);
  }

  const teammate = await updateTeammate(teammateId, rest);
  return NextResponse.json(teammate);
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ teammateId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { teammateId } = await params;
  await softDeleteTeammate(teammateId);
  return new NextResponse(null, { status: 204 });
}
