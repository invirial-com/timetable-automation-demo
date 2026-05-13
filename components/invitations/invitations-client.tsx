'use client';

import { useState } from 'react';
import { EmailInput } from '@/components/auth/email-input';
import { ALLOWED_DOMAIN } from '@/lib/auth/email';

interface Invite {
  id: string;
  email: string;
  createdAt: string;
  expiresAt: string;
  consumedAt: string | null;
}

function statusFor(invite: Invite): 'Accepted' | 'Expired' | 'Pending' {
  if (invite.consumedAt) return 'Accepted';
  if (new Date(invite.expiresAt).getTime() < Date.now()) return 'Expired';
  return 'Pending';
}

function fmt(iso: string) {
  return new Date(iso).toLocaleString();
}

export function InvitationsClient({ initialInvites }: { initialInvites: Invite[] }) {
  const [invites, setInvites] = useState<Invite[]>(initialInvites);
  const [emailValue, setEmailValue] = useState('');
  const [domainHint, setDomainHint] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const res = await fetch('/api/invites', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: emailValue }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? 'Could not send invite.');
        return;
      }
      setInvites(prev => [
        {
          id: data.invite.id,
          email: data.invite.email,
          createdAt: data.invite.createdAt,
          expiresAt: data.invite.expiresAt,
          consumedAt: null,
        },
        ...prev,
      ]);
      setInfo(`Invite sent to ${data.invite.email}.`);
      setEmailValue('');
      setDomainHint('');
    } catch {
      setError('Network error. Try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={submit}
        className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4"
      >
        <div>
          <label htmlFor="invite-email" className="block text-sm font-medium text-gray-700 mb-1.5">
            Invite a teammate
          </label>
          <EmailInput
            id="invite-email"
            value={emailValue}
            onChange={v => {
              setEmailValue(v);
              setDomainHint('');
            }}
            onDomainMismatch={() => setDomainHint(`Only @${ALLOWED_DOMAIN} addresses can be invited.`)}
            autoComplete="off"
            required
          />
          {domainHint && <p className="mt-1 text-xs text-amber-600">{domainHint}</p>}
        </div>
        {info && <p className="text-sm text-emerald-700">{info}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={loading || !emailValue}
          className="bg-indigo-600 text-white py-2 px-4 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
        >
          {loading ? 'Sending…' : 'Send invitation'}
        </button>
      </form>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="text-left px-4 py-2 font-medium">Email</th>
              <th className="text-left px-4 py-2 font-medium">Status</th>
              <th className="text-left px-4 py-2 font-medium">Sent</th>
              <th className="text-left px-4 py-2 font-medium">Expires</th>
            </tr>
          </thead>
          <tbody>
            {invites.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-gray-400">
                  No invitations yet.
                </td>
              </tr>
            ) : (
              invites.map(inv => {
                const status = statusFor(inv);
                const statusClass =
                  status === 'Accepted'
                    ? 'bg-emerald-100 text-emerald-700'
                    : status === 'Expired'
                      ? 'bg-gray-100 text-gray-500'
                      : 'bg-amber-100 text-amber-700';
                return (
                  <tr key={inv.id} className="border-t border-gray-100">
                    <td className="px-4 py-2 text-gray-900">{inv.email}</td>
                    <td className="px-4 py-2">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${statusClass}`}>
                        {status}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-gray-500">{fmt(inv.createdAt)}</td>
                    <td className="px-4 py-2 text-gray-500">{fmt(inv.expiresAt)}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
