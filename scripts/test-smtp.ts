import './_load-env';
import { sendMail, verifySmtp } from '../lib/email/smtp';

async function main() {
  const to = process.argv[2];
  if (!to) {
    console.error('Usage: npx tsx scripts/test-smtp.ts <recipient-email>');
    process.exit(1);
  }
  console.log('Verifying SMTP connection…');
  await verifySmtp();
  console.log('OK. Sending test email to', to);
  await sendMail({
    to,
    subject: 'TimeTable SMTP test',
    text: 'If you received this, Gmail SMTP is working.',
    html: '<p>If you received this, Gmail SMTP is working.</p>',
  });
  console.log('Sent.');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
