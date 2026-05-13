import crypto from 'node:crypto';

const TICKET_TTL_MS = 10 * 60 * 1000;

function getSecret(): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('NEXTAUTH_SECRET must be set');
  return secret;
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
}

export interface TicketPayload {
  userId: string;
  email: string;
  purpose: 'login';
  iat: number;
}

export function issueLoginTicket(userId: string, email: string): string {
  const payload: TicketPayload = { userId, email, purpose: 'login', iat: Date.now() };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = sign(body);
  return `${body}.${sig}`;
}

export function verifyLoginTicket(ticket: string): TicketPayload | null {
  const parts = ticket.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = sign(body);
  if (
    sig.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
  ) {
    return null;
  }
  let payload: TicketPayload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (payload.purpose !== 'login') return null;
  if (Date.now() - payload.iat > TICKET_TTL_MS) return null;
  return payload;
}
