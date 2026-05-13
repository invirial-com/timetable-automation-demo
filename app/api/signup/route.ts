import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { findValidInviteByToken, consumeInvite } from '@/lib/db/queries/invites';
import { createUser, getUserByEmail } from '@/lib/db/queries/users';
import { hashPassword, validatePasswordStrength } from '@/lib/auth/passwords';
import { isAllowedDomain } from '@/lib/auth/email';

const PreviewBody = z.object({ token: z.string().min(8) });

// GET-style preview: client posts the token to fetch the invited email shown readonly on the form.
export async function POST(req: NextRequest) {
  let parsed;
  try {
    parsed = z
      .union([
        PreviewBody,
        z.object({
          token: z.string().min(8),
          name: z.string().min(1).max(120),
          password: z.string().min(1).max(256),
        }),
      ])
      .parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid request.', code: 'BAD_REQUEST' }, { status: 400 });
  }

  const invite = await findValidInviteByToken(parsed.token);
  if (!invite) {
    return NextResponse.json(
      { error: 'This invite is invalid or has expired.', code: 'INVITE_INVALID' },
      { status: 400 }
    );
  }
  if (!isAllowedDomain(invite.email)) {
    return NextResponse.json(
      { error: 'Invalid invite email.', code: 'BAD_DOMAIN' },
      { status: 400 }
    );
  }

  // Preview mode (just token): return the invited email
  if (!('name' in parsed)) {
    return NextResponse.json({ email: invite.email });
  }

  const strengthError = validatePasswordStrength(parsed.password);
  if (strengthError) {
    return NextResponse.json({ error: strengthError, code: 'WEAK_PASSWORD' }, { status: 400 });
  }

  const dupe = await getUserByEmail(invite.email);
  if (dupe) {
    return NextResponse.json(
      { error: 'An account with this email already exists.', code: 'USER_EXISTS' },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(parsed.password);
  const user = await createUser({
    email: invite.email,
    name: parsed.name.trim(),
    passwordHash,
    emailVerified: true,
  });
  await consumeInvite(invite.id);

  return NextResponse.json({ ok: true, email: user.email });
}
