import { z } from "zod";
import { analyzePosting, type Analysis, type PostingHistory } from "./analyze";
import { companyKey, simhash } from "./analyze/text";
import { importFromUrl, type AtsSource } from "./ats";
import { getDb } from "./db";
import { lookupHistory, recordSighting, type SightingInput } from "./db/history";

export const CheckRequestSchema = z
  .object({
    text: z.string().trim().max(30_000).optional(),
    url: z.string().trim().url().max(2_000).optional(),
    company: z.string().trim().max(120).optional(),
    title: z.string().trim().max(200).optional(),
    /** YYYY-MM-DD, for pasted postings where the user knows the posted date. */
    postedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .refine((v) => v.url || (v.text && v.text.length >= 40), {
    message: "Paste at least a few sentences of the job description, or a job-board link.",
  });

export type CheckRequest = z.infer<typeof CheckRequestSchema>;

export interface CheckResult {
  posting: {
    text: string;
    title?: string;
    company?: string;
    source: AtsSource | "paste";
    sourceUrl?: string;
    postedAt?: string;
    location?: string | null;
  };
  analysis: Analysis;
  history: PostingHistory & { tracked: boolean };
}

export class CheckError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export async function runCheck(req: CheckRequest): Promise<CheckResult> {
  let posting: CheckResult["posting"];

  if (req.url) {
    const imported = await importFromUrl(req.url);
    if (!imported.ok) throw new CheckError(imported.message, imported.reason === "error" ? 502 : 422);
    const p = imported.posting;
    posting = {
      text: p.text,
      title: p.title,
      company: p.company,
      source: p.source,
      sourceUrl: p.sourceUrl,
      postedAt: p.postedAt?.toISOString(),
      location: p.location,
    };
  } else {
    posting = {
      text: req.text!,
      title: req.title || undefined,
      company: req.company || undefined,
      source: "paste",
      postedAt: req.postedAt ? new Date(`${req.postedAt}T12:00:00Z`).toISOString() : undefined,
    };
  }

  const postedAt = posting.postedAt ? new Date(posting.postedAt) : undefined;
  const sighting: SightingInput = {
    simhash: simhash(posting.text),
    companyKey: posting.company ? companyKey(posting.company) : "",
    company: posting.company,
    title: posting.title,
    source: posting.source,
    sourceUrl: posting.sourceUrl,
    reportedPostedAt: postedAt ?? null,
  };

  // History is a bonus: if the database is unavailable, still return a text-only analysis.
  let db: Awaited<ReturnType<typeof getDb>> | null = null;
  let history: PostingHistory | undefined;
  try {
    db = await getDb();
    history = await lookupHistory(db, sighting);
  } catch (err) {
    console.error("history lookup failed", err);
  }

  const analysis = analyzePosting(posting.text, {
    company: posting.company,
    title: posting.title,
    sourceUrl: posting.sourceUrl,
    postedAt,
    history,
  });

  let recorded: PostingHistory | undefined;
  if (db) {
    try {
      recorded = (await recordSighting(db, sighting, analysis)).history;
    } catch (err) {
      console.error("recording sighting failed", err);
    }
  }

  return {
    posting,
    analysis,
    history: recorded
      ? { ...recorded, tracked: true }
      : { firstSeen: new Date(), timesSeen: 1, repostCount: 0, similarOpenAtCompany: 0, stillOpen: null, tracked: false },
  };
}
