import { and, eq, isNotNull, lt, ne, or, isNull, sql } from "drizzle-orm";
import type { PostingHistory } from "../analyze/types";
import type { Db } from ".";
import { postings, sightings } from "./schema";

/** Max SimHash bit difference to treat two postings as the same job. */
const SAME_COMPANY_THRESHOLD = 8;
const ANY_COMPANY_THRESHOLD = 4;
/** Looser threshold for "near-identical listings" (e.g. same role cloned across cities). */
const SIMILAR_LISTING_THRESHOLD = 12;

const distance = (h: bigint) => sql<number>`bit_count((${postings.simhash} # ${h.toString()}::bigint)::bit(64))`;

export interface SightingInput {
  simhash: bigint;
  companyKey: string;
  company?: string;
  title?: string;
  source: string;
  sourceUrl?: string;
  reportedPostedAt?: Date | null;
}

/** Find the posting this text belongs to: exact source URL first, then nearest fingerprint. */
export async function findPosting(db: Db, input: SightingInput) {
  if (input.sourceUrl) {
    const [byUrl] = await db.select().from(postings).where(eq(postings.sourceUrl, input.sourceUrl)).limit(1);
    if (byUrl) return byUrl;
  }
  const threshold = input.companyKey ? SAME_COMPANY_THRESHOLD : ANY_COMPANY_THRESHOLD;
  const [nearest] = await db
    .select()
    .from(postings)
    .where(and(input.companyKey ? eq(postings.companyKey, input.companyKey) : undefined, sql`${distance(input.simhash)} <= ${threshold}`))
    .orderBy(distance(input.simhash))
    .limit(1);
  return nearest ?? null;
}

/** Look up what we already know about a posting, without recording anything. */
export async function lookupHistory(db: Db, input: SightingInput): Promise<PostingHistory | undefined> {
  const posting = await findPosting(db, input);
  if (!posting) return undefined;
  return historyFor(db, posting, input);
}

async function historyFor(db: Db, posting: typeof postings.$inferSelect, input: SightingInput): Promise<PostingHistory> {
  const [dates] = await db
    .select({ n: sql<number>`count(distinct date_trunc('day', ${sightings.reportedPostedAt}))::int` })
    .from(sightings)
    .where(eq(sightings.postingId, posting.id));

  // Include the date reported right now, in case this sighting hasn't been stored yet.
  let repostCount = Number(dates?.n ?? 0);
  if (input.reportedPostedAt) {
    const [same] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(sightings)
      .where(
        and(
          eq(sightings.postingId, posting.id),
          sql`date_trunc('day', ${sightings.reportedPostedAt}) = date_trunc('day', ${input.reportedPostedAt.toISOString()}::timestamptz)`,
        ),
      );
    if (Number(same?.n ?? 0) === 0) repostCount += 1;
  }

  let similarOpenAtCompany = 0;
  if (posting.companyKey) {
    const [similar] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(postings)
      .where(
        and(
          eq(postings.companyKey, posting.companyKey),
          ne(postings.id, posting.id),
          or(isNull(postings.stillOpen), eq(postings.stillOpen, true)),
          sql`${distance(posting.simhash)} <= ${SIMILAR_LISTING_THRESHOLD}`,
        ),
      );
    similarOpenAtCompany = Number(similar?.n ?? 0);
  }

  return {
    firstSeen: posting.firstSeen,
    timesSeen: posting.timesSeen,
    repostCount,
    similarOpenAtCompany,
    stillOpen: posting.stillOpen,
  };
}

/**
 * Record that someone checked this posting and return its history (including this check).
 * No transaction: Neon's HTTP driver doesn't support them, and a lost increment here is harmless.
 */
export async function recordSighting(
  db: Db,
  input: SightingInput,
  scores: { scamScore: number; ghostScore: number },
): Promise<{ postingId: number; history: PostingHistory; isNew: boolean }> {
  const existing = await findPosting(db, input);
  let posting: typeof postings.$inferSelect;

  if (existing) {
    [posting] = await db
      .update(postings)
      .set({
        lastSeen: new Date(),
        timesSeen: sql`${postings.timesSeen} + 1`,
        // Fill in metadata we didn't have before (e.g. pasted first, imported later).
        company: existing.company ?? input.company,
        title: existing.title ?? input.title,
        sourceUrl: existing.sourceUrl ?? input.sourceUrl,
        source: existing.sourceUrl ? existing.source : input.sourceUrl ? input.source : existing.source,
      })
      .where(eq(postings.id, existing.id))
      .returning();
  } else {
    [posting] = await db
      .insert(postings)
      .values({
        simhash: input.simhash,
        companyKey: input.companyKey,
        company: input.company,
        title: input.title,
        source: input.source,
        sourceUrl: input.sourceUrl,
        stillOpen: input.sourceUrl ? true : null,
        lastCheckedAt: input.sourceUrl ? new Date() : null,
      })
      .onConflictDoUpdate({ target: postings.sourceUrl, set: { lastSeen: new Date() } })
      .returning();
  }

  await db.insert(sightings).values({
    postingId: posting.id,
    reportedPostedAt: input.reportedPostedAt ?? null,
    scamScore: scores.scamScore,
    ghostScore: scores.ghostScore,
  });

  return { postingId: posting.id, history: await historyFor(db, posting, { ...input, reportedPostedAt: null }), isNew: !existing };
}

/** Postings with a job-board URL that haven't been checked in `olderThanHours`. */
export async function postingsDueForRecheck(db: Db, olderThanHours: number, limit: number) {
  const cutoff = new Date(Date.now() - olderThanHours * 3_600_000);
  return db
    .select({ id: postings.id, sourceUrl: postings.sourceUrl })
    .from(postings)
    .where(
      and(
        isNotNull(postings.sourceUrl),
        or(isNull(postings.stillOpen), eq(postings.stillOpen, true)),
        or(isNull(postings.lastCheckedAt), lt(postings.lastCheckedAt, cutoff)),
      ),
    )
    .orderBy(sql`${postings.lastCheckedAt} asc nulls first`)
    .limit(limit);
}

export async function markChecked(db: Db, id: number, stillOpen: boolean) {
  await db
    .update(postings)
    .set({ stillOpen, lastCheckedAt: new Date(), closedAt: stillOpen ? null : new Date() })
    .where(eq(postings.id, id));
}
