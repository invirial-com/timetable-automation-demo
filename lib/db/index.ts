import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

// Lazily create the client on first use so importing this module never
// touches DATABASE_URL. Next.js imports route modules at build time to collect
// metadata; connecting (or throwing on a missing URL) then would break the
// Docker build, which has no DATABASE_URL. The check runs on first query.
type DB = PostgresJsDatabase<typeof schema>;

let instance: DB | null = null;

function getDb(): DB {
  if (!instance) {
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL environment variable is not set');
    }
    const client = postgres(process.env.DATABASE_URL);
    instance = drizzle(client, { schema });
  }
  return instance;
}

export const db = new Proxy({} as DB, {
  get(_target, prop, receiver) {
    return Reflect.get(getDb() as object, prop, receiver);
  },
}) as DB;
