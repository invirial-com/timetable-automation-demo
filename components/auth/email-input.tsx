'use client';

import { ALLOWED_DOMAIN } from '@/lib/auth/email';

export const INVIRIAL_ONLY = process.env.NEXT_PUBLIC_USE_INVIRIAL_ONLY !== 'false';

// Returns the value the form should submit:
// - When INVIRIAL_ONLY: just the localpart (server appends @invirial.com).
// - Otherwise: a full email address.
//
// `value` is whatever's in state. `onChange` receives the canonicalized value.
// `onDomainMismatch` is called when the user pastes an email whose domain is not
// @invirial.com while INVIRIAL_ONLY is on — UI can show a hint.
export function EmailInput({
  id,
  value,
  onChange,
  onDomainMismatch,
  autoComplete = 'username',
  placeholder,
  required,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  onDomainMismatch?: (typed: string) => void;
  autoComplete?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  function handleChange(raw: string) {
    const trimmed = raw.trim().toLowerCase().replace(/\s/g, '');

    if (INVIRIAL_ONLY) {
      // If the user pasted "name@invirial.com" → drop the suffix.
      // If they pasted "name@other.com" → strip the suffix and flag.
      if (trimmed.includes('@')) {
        const [local, domain] = trimmed.split('@');
        if (domain && domain !== ALLOWED_DOMAIN) {
          onDomainMismatch?.(trimmed);
        }
        onChange(local);
        return;
      }
      onChange(trimmed);
      return;
    }

    onChange(trimmed);
  }

  if (INVIRIAL_ONLY) {
    return (
      <div className="flex rounded-lg border border-gray-300 overflow-hidden focus-within:ring-2 focus-within:ring-indigo-500">
        <input
          id={id}
          type="text"
          value={value}
          onChange={e => handleChange(e.target.value)}
          className="flex-1 px-3 py-2 text-sm focus:outline-none disabled:bg-gray-50"
          placeholder={placeholder ?? 'firstname.lastname'}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
        />
        <span className="px-3 py-2 text-sm bg-gray-50 text-gray-500 border-l border-gray-300 select-none">
          @{ALLOWED_DOMAIN}
        </span>
      </div>
    );
  }

  return (
    <input
      id={id}
      type="email"
      value={value}
      onChange={e => handleChange(e.target.value)}
      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-gray-50"
      placeholder={placeholder ?? 'name@example.com'}
      autoComplete={autoComplete}
      required={required}
      disabled={disabled}
    />
  );
}
