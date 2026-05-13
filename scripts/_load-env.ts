import fs from 'node:fs';
import path from 'node:path';

// Minimal .env loader so tsx scripts can run without a `source .env.local` step.
// Tolerates unquoted values containing spaces (e.g. Gmail App Passwords pasted with spaces).
function parseLine(line: string): [string, string] | null {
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

function loadFile(filename: string): void {
  const filepath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(filepath)) return;
  const contents = fs.readFileSync(filepath, 'utf8');
  for (const line of contents.split(/\r?\n/)) {
    const kv = parseLine(line);
    if (!kv) continue;
    const [k, v] = kv;
    if (process.env[k] === undefined) process.env[k] = v;
  }
}

loadFile('.env.local');
loadFile('.env');
