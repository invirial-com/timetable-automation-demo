function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => {
    switch (c) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

export function otpEmail({
  code,
  ttlMinutes,
  purpose,
}: {
  code: string;
  ttlMinutes: number;
  purpose: 'login' | 'signup';
}) {
  const subjectAction = purpose === 'signup' ? 'Verify your TimeTable email' : 'Your TimeTable sign-in code';
  const intro =
    purpose === 'signup'
      ? 'Use this code to verify your email and finish creating your TimeTable account.'
      : 'Use this code to finish signing in to TimeTable.';

  const subject = subjectAction;
  const text = `${intro}\n\nCode: ${code}\nThis code expires in ${ttlMinutes} minutes.\n\nIf you did not request this, you can ignore this email.`;
  const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#111;line-height:1.5">
  <p>${escapeHtml(intro)}</p>
  <p style="font-size:28px;font-weight:700;letter-spacing:6px;background:#f3f4f6;padding:14px 20px;display:inline-block;border-radius:8px;font-family:ui-monospace,Menlo,monospace">${escapeHtml(code)}</p>
  <p style="color:#6b7280">This code expires in ${ttlMinutes} minutes.</p>
  <p style="color:#6b7280;font-size:13px">If you did not request this, you can ignore this email.</p>
  </body></html>`;
  return { subject, text, html };
}

export function passwordResetEmail({
  resetUrl,
  ttlMinutes,
}: {
  resetUrl: string;
  ttlMinutes: number;
}) {
  const subject = 'Reset your TimeTable password';
  const text = `Someone requested a password reset for your TimeTable account.\n\nOpen this link to choose a new password:\n${resetUrl}\n\nThis link expires in ${ttlMinutes} minutes.\n\nIf you did not request this, you can ignore this email — your password will not change.`;
  const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#111;line-height:1.5">
  <p>Someone requested a password reset for your TimeTable account.</p>
  <p><a href="${escapeHtml(resetUrl)}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">Choose a new password</a></p>
  <p style="color:#6b7280;font-size:13px">Or open this URL: ${escapeHtml(resetUrl)}</p>
  <p style="color:#6b7280;font-size:13px">This link expires in ${ttlMinutes} minutes.</p>
  <p style="color:#6b7280;font-size:13px">If you did not request this, you can ignore this email — your password will not change.</p>
  </body></html>`;
  return { subject, text, html };
}

export function inviteEmail({
  invitedByName,
  signupUrl,
}: {
  invitedByName: string;
  signupUrl: string;
}) {
  const subject = `${invitedByName} invited you to TimeTable`;
  const text = `${invitedByName} invited you to join TimeTable.\n\nOpen this link to create your account:\n${signupUrl}\n\nThis invite expires in 7 days.`;
  const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#111;line-height:1.5">
  <p><strong>${escapeHtml(invitedByName)}</strong> invited you to join TimeTable.</p>
  <p><a href="${escapeHtml(signupUrl)}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">Create your account</a></p>
  <p style="color:#6b7280;font-size:13px">Or open this URL: ${escapeHtml(signupUrl)}</p>
  <p style="color:#6b7280;font-size:13px">This invite expires in 7 days.</p>
  </body></html>`;
  return { subject, text, html };
}
