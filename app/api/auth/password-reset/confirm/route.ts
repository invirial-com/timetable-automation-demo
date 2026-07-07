import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  findValidPasswordResetByToken,
  consumePasswordReset,
} from '@/lib/db/queries/password-resets';
import { getUserById, updateUserPassword } from '@/lib/db/queries/users';
import { hashPassword, validatePasswordStrength } from '@/lib/auth/passwords';

const Body = z.object({
  token: z.string().min(8),
  password: z.string().min(1).max(256).optional(),
});

const INVALID = {
  error: 'This reset link is invalid or has expired.',
  code: 'RESET_INVALID',
};

// Client posts {token} to validate the link, then {token, password} to finalize.
export async function POST(req: NextRequest) {
  let parsed;
  try {
    parsed = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid request.', code: 'BAD_REQUEST' }, { status: 400 });
  }

  const reset = await findValidPasswordResetByToken(parsed.token);
  if (!reset) {
    return NextResponse.json(INVALID, { status: 400 });
  }

  const user = await getUserById(reset.userId);
  if (!user || user.disabledAt) {
    return NextResponse.json(INVALID, { status: 400 });
  }

  // Validate mode: confirm the link is good so the form can render.
  if (!parsed.password) {
    return NextResponse.json({ ok: true });
  }

  const strengthError = validatePasswordStrength(parsed.password);
  if (strengthError) {
    return NextResponse.json({ error: strengthError, code: 'WEAK_PASSWORD' }, { status: 400 });
  }

  const passwordHash = await hashPassword(parsed.password);
  await updateUserPassword(user.id, passwordHash);
  await consumePasswordReset(reset.id);

  return NextResponse.json({ ok: true });
}
