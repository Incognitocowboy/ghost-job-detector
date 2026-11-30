import { bigint, boolean, index, integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

/**
 * One row per distinct job posting. Near-duplicates (reposts with small edits) are
 * merged onto the same row by SimHash distance, so `sightings` builds up a history.
 * We store no user data — only the posting's fingerprint and public metadata.
 */
export const postings = pgTable(
  "postings",
  {
    id: serial("id").primaryKey(),
    simhash: bigint("simhash", { mode: "bigint" }).notNull(),
    companyKey: text("company_key").notNull().default(""),
    company: text("company"),
    title: text("title"),
    source: text("source").notNull().default("paste"), // paste | greenhouse | lever | ashby
    sourceUrl: text("source_url"),
    firstSeen: timestamp("first_seen", { withTimezone: true }).notNull().defaultNow(),
    lastSeen: timestamp("last_seen", { withTimezone: true }).notNull().defaultNow(),
    timesSeen: integer("times_seen").notNull().default(1),
    stillOpen: boolean("still_open"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [
    index("postings_company_key_idx").on(t.companyKey),
    uniqueIndex("postings_source_url_idx").on(t.sourceUrl),
  ],
);

/** Each time someone checks a posting: what date the employer claimed it was posted. */
export const sightings = pgTable(
  "sightings",
  {
    id: serial("id").primaryKey(),
    postingId: integer("posting_id")
      .notNull()
      .references(() => postings.id, { onDelete: "cascade" }),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
    reportedPostedAt: timestamp("reported_posted_at", { withTimezone: true }),
    scamScore: integer("scam_score").notNull(),
    ghostScore: integer("ghost_score").notNull(),
  },
  (t) => [index("sightings_posting_idx").on(t.postingId)],
);

/** Fixed-window rate limiting keyed by a hashed IP — keeps the AI endpoint from being abused. */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  count: integer("count").notNull(),
});
