import { NextResponse } from "next/server";
import { importFromUrl } from "@/lib/ats";
import { getDb } from "@/lib/db";
import { markChecked, postingsDueForRecheck } from "@/lib/db/history";

export const runtime = "nodejs";
export const maxDuration = 60;

const BATCH = 40;
const CONCURRENCY = 5;

/**
 * Runs daily via Vercel Cron (see vercel.json). Re-fetches every tracked job-board posting
 * so we learn when employers close them — and which ones stay open for months.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getDb();
  const due = await postingsDueForRecheck(db, 20, BATCH);
  const summary = { checked: 0, stillOpen: 0, closed: 0, errors: 0 };

  // Small worker pool: polite to the job boards and well inside the function time limit.
  const queue = [...due];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        const result = await importFromUrl(p.sourceUrl!);
        summary.checked++;
        if (result.ok) {
          await markChecked(db, p.id, true);
          summary.stillOpen++;
        } else if (result.reason === "closed") {
          await markChecked(db, p.id, false);
          summary.closed++;
        } else {
          summary.errors++; // transient — try again tomorrow
        }
      }
    }),
  );

  return NextResponse.json(summary);
}
