import { sql } from "drizzle-orm";
import { getDb } from "./db";
import { postings, sightings } from "./db/schema";

export interface SiteStats {
  checks: number;
  postings: number;
  flagged: number;
}

/** Public counters for the homepage. Returns null if the database isn't reachable. */
export async function getSiteStats(): Promise<SiteStats | null> {
  try {
    const db = await getDb();
    const [s] = await db
      .select({
        checks: sql<number>`count(*)::int`,
        flagged: sql<number>`count(distinct ${sightings.postingId}) filter (where greatest(${sightings.scamScore}, ${sightings.ghostScore}) >= 60)::int`,
      })
      .from(sightings);
    const [p] = await db.select({ n: sql<number>`count(*)::int` }).from(postings);
    return { checks: Number(s.checks), postings: Number(p.n), flagged: Number(s.flagged) };
  } catch (err) {
    console.error("stats unavailable", err);
    return null;
  }
}
