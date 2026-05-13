import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { listInvitesByUser } from '@/lib/db/queries/invites';
import { InvitationsClient } from '@/components/invitations/invitations-client';
import { isInvirialOnly, ALLOWED_DOMAIN } from '@/lib/auth/email';

export default async function InvitationsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/login');

  const invites = await listInvitesByUser(session.user.id);
  const locked = isInvirialOnly();

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold text-gray-900 mb-1">Invitations</h1>
      <p className="text-sm text-gray-500 mb-6">
        {locked ? (
          <>
            Invite a teammate at <span className="font-medium">@{ALLOWED_DOMAIN}</span> to create a TimeTable account.
          </>
        ) : (
          <>Invite someone by email to create a TimeTable account.</>
        )}
      </p>
      <InvitationsClient
        initialInvites={invites.map(i => ({
          id: i.id,
          email: i.email,
          createdAt: i.createdAt.toISOString(),
          expiresAt: i.expiresAt.toISOString(),
          consumedAt: i.consumedAt?.toISOString() ?? null,
        }))}
      />
    </div>
  );
}
