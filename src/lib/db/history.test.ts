import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from ".";
import { EXAMPLES } from "../examples";
import { companyKey, simhash } from "../analyze/text";
import { lookupHistory, markChecked, postingsDueForRecheck, recordSighting, type SightingInput } from "./history";

const scores = { scamScore: 0, ghostScore: 0 };
const input = (text: string, extra: Partial<SightingInput> = {}): SightingInput => ({
  simhash: simhash(text),
  companyKey: companyKey("Helix Analytics"),
  company: "Helix Analytics",
  source: "paste",
  ...extra,
});

describe("posting history (real Postgres via PGlite)", () => {
  let db: Db;
  beforeEach(async () => {
    db = await createPgliteDb(); // fresh in-memory database per test
  });

  it("merges a lightly edited repost into the same posting and counts reposts", async () => {
    const original = EXAMPLES.ghost.text;
    const repost = original.replace("growing team", "rapidly growing team");

    const first = await recordSighting(db, input(original, { reportedPostedAt: new Date("2026-06-01") }), scores);
    expect(first.isNew).toBe(true);
    expect(first.history.timesSeen).toBe(1);

    const second = await recordSighting(db, input(repost, { reportedPostedAt: new Date("2026-09-01") }), scores);
    expect(second.isNew).toBe(false);
    expect(second.postingId).toBe(first.postingId);
    expect(second.history.timesSeen).toBe(2);
    expect(second.history.repostCount).toBe(2);
  });

  it("keeps unrelated postings separate", async () => {
    const a = await recordSighting(db, input(EXAMPLES.ghost.text), scores);
    const b = await recordSighting(db, input(EXAMPLES.legit.text), scores);
    expect(b.postingId).not.toBe(a.postingId);
  });

  it("lookupHistory counts a new posted date as a repost before it is recorded", async () => {
    await recordSighting(db, input(EXAMPLES.ghost.text, { reportedPostedAt: new Date("2026-06-01") }), scores);
    const h = await lookupHistory(db, input(EXAMPLES.ghost.text, { reportedPostedAt: new Date("2026-10-01") }));
    expect(h?.repostCount).toBe(2);
    expect(await lookupHistory(db, input(EXAMPLES.legit.text))).toBeUndefined();
  });

  it("tracks job-board postings for the daily re-check and records closures", async () => {
    const url = "https://boards.greenhouse.io/helix/jobs/1";
    const { postingId } = await recordSighting(db, input(EXAMPLES.ghost.text, { source: "greenhouse", sourceUrl: url }), scores);
    expect(await postingsDueForRecheck(db, 24, 10)).toHaveLength(0); // just checked on import
    expect(await postingsDueForRecheck(db, -1, 10)).toEqual([{ id: postingId, sourceUrl: url }]);

    await markChecked(db, postingId, false);
    const h = await lookupHistory(db, input(EXAMPLES.ghost.text, { sourceUrl: url }));
    expect(h?.stillOpen).toBe(false);
    expect(await postingsDueForRecheck(db, -1, 10)).toHaveLength(0); // closed postings aren't re-checked
  });
});
