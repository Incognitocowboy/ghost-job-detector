// Applies SQL migrations in ./drizzle to the Neon database in DATABASE_URL.
// Runs automatically on Vercel via the `vercel-build` script; skipped when no database is configured.
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

if (!process.env.DATABASE_URL) {
  console.log("DATABASE_URL not set — skipping migrations (the app will use an in-memory database).");
  process.exit(0);
}

await migrate(drizzle(neon(process.env.DATABASE_URL)), { migrationsFolder: "./drizzle" });
console.log("Migrations applied.");
