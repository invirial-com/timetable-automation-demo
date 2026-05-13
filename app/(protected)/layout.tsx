import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { AppNav } from '@/components/app-nav';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);

  // No session, or token was invalidated (e.g. user disabled) — bounce to login.
  if (!session?.user?.id) {
    redirect('/login');
  }

  return (
    <div className="flex min-h-screen">
      <AppNav user={session.user} />
      <main className="flex-1 p-8 bg-gray-50 overflow-auto">{children}</main>
    </div>
  );
}
