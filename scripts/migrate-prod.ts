import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { spawnSync } from 'node:child_process';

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

async function main() {
  const envFile = process.env.ENV_FILE || '.env.production';
  const env = loadEnvFile(envFile);

  const dbUrl = env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error(`${envFile} is missing DATABASE_URL`);
  }

  console.log(`\nAbout to run drizzle-kit migrate against:`);
  console.log(`  env file:     ${envFile}`);
  console.log(`  DATABASE_URL: ${redactUrl(dbUrl)}\n`);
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

  const result = spawnSync('npx', ['drizzle-kit', 'migrate'], {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });

  process.exit(result.status ?? 1);
}

main().catch(err => {
  console.error(err.message || err);
  process.exit(1);
});
