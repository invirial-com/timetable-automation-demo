import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { resolveSubmittedEmail } from '@/lib/auth/email';
import { createInvite, listInvitesByUser } from '@/lib/db/queries/invites';
import { getUserByEmail, getUserById } from '@/lib/db/queries/users';
import { sendMail } from '@/lib/email/smtp';
import { inviteEmail } from '@/lib/email/templates';

const Body = z.object({
  email: z.string().min(1).max(254),
});

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  const invites = await listInvitesByUser(session.user.id);
  return NextResponse.json({
    invites: invites.map(i => ({
      id: i.id,
      email: i.email,
      createdAt: i.createdAt,
      expiresAt: i.expiresAt,
      consumedAt: i.consumedAt,
    })),
  });
}

export async function POST(req: NextRequest) {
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

  const resolved = resolveSubmittedEmail(parsed.email);
  if ('error' in resolved) {
    return NextResponse.json(
      { error: resolved.error, code: 'BAD_EMAIL' },
      { status: 400 }
    );
  }
  const email = resolved.email;

  const existing = await getUserByEmail(email);
  if (existing) {
    return NextResponse.json(
      { error: 'A user with that email already exists.', code: 'USER_EXISTS' },
      { status: 409 }
    );
  }

  const { invite, rawToken } = await createInvite({
    email,
    invitedByUserId: session.user.id,
  });

  const inviter = await getUserById(session.user.id);
  const origin = req.nextUrl.origin;
  const signupUrl = `${origin}/signup?token=${encodeURIComponent(rawToken)}`;
  const { subject, html, text } = inviteEmail({
    invitedByName: inviter?.name ?? 'A teammate',
    signupUrl,
  });

  try {
    await sendMail({ to: email, subject, html, text });
  } catch (err) {
    console.error('Failed to send invite email', err);
    return NextResponse.json(
      { error: 'Invite created but email failed.', code: 'EMAIL_FAILED', inviteId: invite.id },
      { status: 502 }
    );
  }

  return NextResponse.json({
    invite: {
      id: invite.id,
      email: invite.email,
      createdAt: invite.createdAt,
      expiresAt: invite.expiresAt,
    },
  });
}
