import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { spawnSync } from 'node:child_process';
import postgres from 'postgres';

function parseEnvLine(line: string): [string, string] | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  const eq = trimmed.indexOf('=');
  if (eq < 0) return null;
  const key = trimmed.slice(0, eq).trim();
  let value = trimmed.slice(eq + 1).trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  return [key, value];
}

function loadEnvFile(filename: string): Record<string, string> {
  const filepath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(filepath)) {
    throw new Error(`${filename} not found at ${filepath}`);
  }
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(filepath, 'utf8').split(/\r?\n/)) {
    const kv = parseEnvLine(line);
    if (kv) out[kv[0]] = kv[1];
  }
  return out;
}

function redactUrl(url: string): string {
  try {
    const u = new URL(url);
    if (u.password) u.password = '***';
    return u.toString();
  } catch {
    return url;
  }
}

function countLocalMigrations(): number {
  // Drizzle records one entry per migration in drizzle/meta/_journal.json.
  const journalPath = path.resolve(process.cwd(), 'drizzle/meta/_journal.json');
  if (!fs.existsSync(journalPath)) return 0;
  const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as { entries?: unknown[] };
  return Array.isArray(journal.entries) ? journal.entries.length : 0;
}

async function countAppliedMigrations(dbUrl: string): Promise<number | null> {
  // Returns null if the table doesn't exist yet (fresh database).
  const sql = postgres(dbUrl, { max: 1, idle_timeout: 5 });
  try {
    const rows = await sql<{ count: string }[]>`
      SELECT COUNT(*)::text AS count
      FROM drizzle.__drizzle_migrations
    `;
    return Number(rows[0].count);
  } catch (err) {
    const code = (err as { code?: string }).code;
    // 42P01 = undefined_table, 3F000 = invalid_schema_name
    if (code === '42P01' || code === '3F000') return null;
    throw err;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

async function main() {
  const envFile = process.env.ENV_FILE || '.env.production';
  const env = loadEnvFile(envFile);

  const dbUrl = env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error(`${envFile} is missing DATABASE_URL`);
  }

  const localCount = countLocalMigrations();

  console.log(`\nAbout to run drizzle-kit migrate against:`);
  console.log(`  env file:     ${envFile}`);
  console.log(`  DATABASE_URL: ${redactUrl(dbUrl)}`);
  console.log(`  migrations on disk: ${localCount}\n`);
  console.log(
    'Tip: this should be the DIRECT (non-pooled) connection string.\n' +
      'PgBouncer / transaction-pooled URLs break drizzle-kit migrate.\n',
  );

  const rl = readline.createInterface({ input: stdin, output: stdout });
  const answer = (await rl.question('Type "migrate" to proceed: ')).trim();
  rl.close();

  if (answer !== 'migrate') {
    console.log('Aborted.');
    process.exit(1);
  }

  const before = await countAppliedMigrations(dbUrl);
  console.log(
    `\nAlready applied on target: ${before === null ? '(none — fresh database)' : before}\n`,
  );

  const result = spawnSync('npx', ['drizzle-kit', 'migrate'], {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });

  if (result.status !== 0) {
    console.error(`\n✗ drizzle-kit migrate exited with status ${result.status}`);
    process.exit(result.status ?? 1);
  }

  const after = await countAppliedMigrations(dbUrl);
  if (after === null) {
    console.error('\n✗ migrate reported success but __drizzle_migrations table not found.');
    process.exit(1);
  }

  const applied = after - (before ?? 0);
  if (applied === 0) {
    console.log(`✓ Up to date — no new migrations (${after}/${localCount} applied).`);
  } else {
    console.log(`✓ Applied ${applied} migration(s) (${after}/${localCount} total).`);
  }
  process.exit(0);
}

main().catch(err => {
  console.error(err.message || err);
  process.exit(1);
});
