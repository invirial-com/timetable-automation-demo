'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';

const NAV_ITEMS = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Teams', href: '/teams' },
  { label: 'Invitations', href: '/invitations' },
  { label: 'Accounts', href: '/accounts' },
];

interface User {
  name?: string | null;
  email?: string | null;
}

export function AppNav({ user }: { user: User }) {
  const pathname = usePathname();

  return (
    <nav className="w-56 flex-shrink-0 flex flex-col bg-gray-900 text-white min-h-screen">
      <div className="px-5 py-5 border-b border-gray-700">
        <span className="text-lg font-semibold tracking-tight">TimeTable</span>
      </div>

      <div className="flex-1 px-3 py-4 space-y-1">
        {NAV_ITEMS.map(item => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'text-gray-300 hover:bg-gray-800 hover:text-white'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      <div className="px-5 py-4 border-t border-gray-700">
        <p className="text-sm font-medium text-gray-200 truncate">{user?.name}</p>
        <p className="text-xs text-gray-500 truncate mt-0.5">{user?.email}</p>
        <button
          onClick={() => signOut({ callbackUrl: '/login' })}
          className="mt-3 text-xs text-gray-400 hover:text-white transition-colors"
        >
          Sign out
        </button>
      </div>
    </nav>
  );
}
