import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { listUsers } from '@/lib/db/queries/users';
import { AccountsClient } from '@/components/accounts/accounts-client';

export default async function AccountsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/login');

  const accounts = await listUsers();

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-semibold text-gray-900 mb-1">Accounts</h1>
      <p className="text-sm text-gray-500 mb-6">
        All accounts in the system. You can disable or re-enable accounts that you invited.
      </p>
      <AccountsClient
        currentUserId={session.user.id}
        initialAccounts={accounts.map(a => ({
          id: a.id,
          email: a.email,
          name: a.name,
          invitedByUserId: a.invitedByUserId,
          disabledAt: a.disabledAt?.toISOString() ?? null,
          createdAt: a.createdAt.toISOString(),
          lastLoginAt: a.lastLoginAt?.toISOString() ?? null,
        }))}
      />
    </div>
  );
}
