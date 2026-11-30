import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Db } from "./db";
import { rateLimits } from "./db/schema";

/** Hash the IP so we never store raw addresses. */
export function clientKey(req: Request, bucket: string): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  const salt = process.env.RATE_LIMIT_SALT ?? "ghostjob";
  return `${bucket}:${createHash("sha256").update(salt + ip).digest("hex").slice(0, 32)}`;
}

/**
 * Fixed-window counter in one atomic upsert — no Redis needed. Returns whether the
 * request is allowed and how many seconds until the window resets.
 */
export async function rateLimit(db: Db, key: string, limit: number, windowSeconds: number) {
  const expired = sql`${rateLimits.windowStart} < now() - make_interval(secs => ${windowSeconds})`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart: sql`now()`, count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        windowStart: sql`case when ${expired} then now() else ${rateLimits.windowStart} end`,
      },
    })
    .returning({ count: rateLimits.count, windowStart: rateLimits.windowStart });
  const resetIn = Math.max(0, Math.ceil((row.windowStart.getTime() + windowSeconds * 1000 - Date.now()) / 1000));
  return { allowed: row.count <= limit, remaining: Math.max(0, limit - row.count), resetIn };
}
