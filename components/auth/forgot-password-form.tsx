'use client';

import { useState } from 'react';
import Link from 'next/link';
import { EmailInput, INVIRIAL_ONLY } from '@/components/auth/email-input';
import { emailFromLocalpart, ALLOWED_DOMAIN } from '@/lib/auth/email';

export function ForgotPasswordForm() {
  const [emailValue, setEmailValue] = useState('');
  const [domainHint, setDomainHint] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [ttlMinutes, setTtlMinutes] = useState(30);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const email = INVIRIAL_ONLY ? emailFromLocalpart(emailValue) : emailValue;
      const res = await fetch('/api/auth/password-reset/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? 'Could not send reset email.');
        return;
      }
      if (typeof data.ttlMinutes === 'number') setTtlMinutes(data.ttlMinutes);
      setSent(true);
    } catch {
      setError('Network error. Try again.');
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
        <p className="text-sm text-gray-700">
          If an account exists for that email, we&apos;ve sent a link to reset your password. The
          link expires in {ttlMinutes} minutes.
        </p>
        <p className="text-sm text-gray-500">
          Check your inbox (and spam folder). You can close this page once you&apos;ve reset your
          password.
        </p>
        <Link href="/login" className="inline-block text-sm text-indigo-600 hover:underline">
          ← Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4"
    >
      <p className="text-sm text-gray-600">
        Enter your account email and we&apos;ll send you a link to reset your password.
      </p>
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">
          Email
        </label>
        <EmailInput
          id="email"
          value={emailValue}
          onChange={v => {
            setEmailValue(v);
            setDomainHint('');
          }}
          onDomainMismatch={() => setDomainHint(`Only @${ALLOWED_DOMAIN} addresses are allowed.`)}
          required
        />
        {domainHint && <p className="mt-1 text-xs text-amber-600">{domainHint}</p>}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={loading || !emailValue}
        className="w-full bg-indigo-600 text-white py-2 px-4 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
      >
        {loading ? 'Sending…' : 'Send reset link'}
      </button>
      <Link
        href="/login"
        className="block text-center text-xs text-gray-500 hover:underline"
      >
        ← Back to sign in
      </Link>
    </form>
  );
}
