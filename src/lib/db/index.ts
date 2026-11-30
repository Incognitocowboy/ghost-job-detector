import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * Production: Neon serverless Postgres over HTTP (DATABASE_URL), migrated at build time.
 * Local dev / tests: PGlite — real Postgres compiled to WASM, running in-process — so
 * `npm run dev` works with zero setup and the same SQL runs everywhere.
 */
export async function createPgliteDb(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return db as unknown as Db;
}

async function createDb(): Promise<Db> {
  if (process.env.DATABASE_URL) {
    const { neon } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-http");
    return drizzle(neon(process.env.DATABASE_URL), { schema }) as unknown as Db;
  }
  // On Vercel without a database, fall back to memory so the app still works (history resets).
  return createPgliteDb(process.env.VERCEL ? undefined : path.join(process.cwd(), ".pglite"));
}

const g = globalThis as unknown as { __ghostjobDb?: Promise<Db> };

/** One shared connection per server instance (survives Next.js hot reloads in dev). */
export function getDb(): Promise<Db> {
  g.__ghostjobDb ??= createDb().catch((err) => {
    g.__ghostjobDb = undefined;
    throw err;
  });
  return g.__ghostjobDb;
}

export { schema };
