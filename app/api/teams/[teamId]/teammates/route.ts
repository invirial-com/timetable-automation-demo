import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { createTeammate, TeammateEmailConflictError } from '@/lib/db/queries/teammates';
import { z } from 'zod';

const createTeammateSchema = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  email: z.string().email(),
});

export async function POST(req: Request, { params }: { params: Promise<{ teamId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { teamId } = await params;
  const body = await req.json();
  const parsed = createTeammateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
  }

  try {
    const teammate = await createTeammate({ ...parsed.data, teamId });
    return NextResponse.json(teammate, { status: 201 });
  } catch (err) {
    if (err instanceof TeammateEmailConflictError) {
      return NextResponse.json(
        {
          error: 'A teammate with this email already exists',
          code: 'email_conflict',
          conflict: err.conflict,
        },
        { status: 409 }
      );
    }
    throw err;
  }
}
