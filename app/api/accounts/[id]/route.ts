import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDescendantUserIds, getUserById, setUserDisabled } from '@/lib/db/queries/users';

const Body = z.object({ disabled: z.boolean() });

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized', code: 'UNAUTHORIZED' }, { status: 401 });
  }

  let parsed;
  try {
    parsed = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid request.', code: 'BAD_REQUEST' }, { status: 400 });
  }

  const { id } = await params;

  if (id === session.user.id) {
    return NextResponse.json(
      { error: 'You cannot change your own status.', code: 'SELF_FORBIDDEN' },
      { status: 403 }
    );
  }

  const target = await getUserById(id);
  if (!target) {
    return NextResponse.json({ error: 'Account not found.', code: 'NOT_FOUND' }, { status: 404 });
  }

  const manageable = await getDescendantUserIds(session.user.id);
  if (!manageable.includes(id)) {
    return NextResponse.json(
      { error: 'You can only manage accounts in your invitation chain.', code: 'FORBIDDEN' },
      { status: 403 }
    );
  }

  await setUserDisabled(id, parsed.disabled);

  return NextResponse.json({ ok: true, disabled: parsed.disabled });
}
