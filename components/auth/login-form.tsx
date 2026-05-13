'use client';

import { signIn } from 'next-auth/react';
import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ALLOWED_DOMAIN, emailFromLocalpart } from '@/lib/auth/email';

type Step = 'credentials' | 'otp';

export function LoginForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('credentials');
  const [localpart, setLocalpart] = useState('');
  const [password, setPassword] = useState('');
  const [ticket, setTicket] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const codeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step === 'otp') codeInputRef.current?.focus();
  }, [step]);

  async function submitCredentials(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const res = await fetch('/api/auth/login-init', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: emailFromLocalpart(localpart), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? 'Sign in failed.');
        return;
      }
      setTicket(data.ticket);
      setMaskedEmail(data.email);
      setStep('otp');
      setInfo(`Code sent to ${data.email}. It expires in ${data.ttlMinutes} minutes.`);
    } catch {
      setError('Network error. Try again.');
    } finally {
      setLoading(false);
    }
  }

  async function submitOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await signIn('credentials', {
        ticket,
        code: code.trim(),
        redirect: false,
      });
      if (result?.ok) {
        router.push('/dashboard');
        router.refresh();
      } else {
        setError('Incorrect or expired code.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function resendCode() {
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const res = await fetch('/api/auth/otp/resend', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ticket }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? 'Could not resend code.');
      } else {
        setInfo('A new code has been sent.');
      }
    } finally {
      setLoading(false);
    }
  }

  if (step === 'otp') {
    return (
      <form onSubmit={submitOtp} className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
        <div>
          <p className="text-sm text-gray-700">
            Enter the 6-digit code we sent to <span className="font-medium">{maskedEmail}</span>.
          </p>
        </div>
        <div>
          <label htmlFor="code" className="block text-sm font-medium text-gray-700 mb-1.5">
            Verification code
          </label>
          <input
            ref={codeInputRef}
            id="code"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="one-time-code"
            value={code}
            onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-lg tracking-widest font-mono text-center focus:outline-none focus:ring-2 focus:ring-indigo-500"
            maxLength={6}
            required
          />
        </div>
        {info && <p className="text-sm text-emerald-700">{info}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={loading || code.length !== 6}
          className="w-full bg-indigo-600 text-white py-2 px-4 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
        >
          {loading ? 'Verifying…' : 'Verify and sign in'}
        </button>
        <div className="flex items-center justify-between text-xs text-gray-500">
          <button type="button" onClick={() => setStep('credentials')} className="hover:underline">
            ← Use a different account
          </button>
          <button type="button" onClick={resendCode} disabled={loading} className="hover:underline disabled:opacity-50">
            Resend code
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={submitCredentials} className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">
          Email
        </label>
        <div className="flex rounded-lg border border-gray-300 overflow-hidden focus-within:ring-2 focus-within:ring-indigo-500">
          <input
            id="email"
            type="text"
            value={localpart}
            onChange={e => setLocalpart(e.target.value.replace(/\s/g, ''))}
            className="flex-1 px-3 py-2 text-sm focus:outline-none"
            placeholder="firstname.lastname"
            autoComplete="username"
            required
          />
          <span className="px-3 py-2 text-sm bg-gray-50 text-gray-500 border-l border-gray-300 select-none">
            @{ALLOWED_DOMAIN}
          </span>
        </div>
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1.5">
          Password
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          autoComplete="current-password"
          required
        />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={loading || !localpart || !password}
        className="w-full bg-indigo-600 text-white py-2 px-4 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
      >
        {loading ? 'Sending code…' : 'Continue'}
      </button>
    </form>
  );
}
