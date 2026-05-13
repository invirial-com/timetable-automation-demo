import './_load-env';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { db } from '../lib/db';
import { users } from '../lib/db/schema';
import { eq } from 'drizzle-orm';
import { hashPassword, validatePasswordStrength } from '../lib/auth/passwords';
import { isAllowedDomain, normalizeEmail } from '../lib/auth/email';

async function main() {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    const emailRaw = (process.argv[2] || (await rl.question('Email (@invirial.com): '))).trim();
    const email = normalizeEmail(emailRaw);
    if (!isAllowedDomain(email)) {
      throw new Error(`Email must be @invirial.com (got "${email}")`);
    }

    const name = (process.argv[3] || (await rl.question('Full name: '))).trim();
    if (!name) throw new Error('Name is required.');

    const password = process.argv[4] || (await rl.question('Password (min 8 chars): '));
    const strengthError = validatePasswordStrength(password);
    if (strengthError) throw new Error(strengthError);

    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) {
      throw new Error(`User already exists: ${email}`);
    }

    const passwordHash = await hashPassword(password);
    const [row] = await db
      .insert(users)
      .values({ email, name, passwordHash, emailVerifiedAt: new Date() })
      .returning();

    console.log(`Created user: ${row.email} (id ${row.id})`);
  } finally {
    rl.close();
  }
}

main()
  .then(() => process.exit(0))
  .catch(err => {
    console.error(err.message || err);
    process.exit(1);
  });
