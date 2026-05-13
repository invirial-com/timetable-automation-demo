import nodemailer, { Transporter } from 'nodemailer';

let cached: Transporter | null = null;

function getTransporter(): Transporter {
  if (cached) return cached;

  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = (process.env.SMTP_SECURE ?? 'true') === 'true';
  const user = process.env.SMTP_USER;
  const passRaw = process.env.SMTP_APP_PASSWORD || process.env.SMTP_PASSWORD;

  if (!user || !passRaw) {
    throw new Error(
      'SMTP not configured: SMTP_USER and SMTP_APP_PASSWORD must be set in .env.local'
    );
  }

  // Gmail App Passwords are shown with spaces for readability; spaces are not part of the secret.
  const pass = passRaw.replace(/\s+/g, '');

  cached = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    pool: true,
    maxConnections: 3,
    maxMessages: 50,
  });
  return cached;
}

export interface SendMailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendMail({ to, subject, html, text }: SendMailInput): Promise<void> {
  const from = process.env.EMAIL_FROM || process.env.SMTP_USER;
  if (!from) throw new Error('EMAIL_FROM (or SMTP_USER) must be set');
  await getTransporter().sendMail({ from, to, subject, html, text });
}

export async function verifySmtp(): Promise<void> {
  await getTransporter().verify();
}
