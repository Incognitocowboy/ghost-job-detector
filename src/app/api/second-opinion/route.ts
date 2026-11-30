import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { z } from "zod";
import { aiEnabled, getSecondOpinion } from "@/lib/ai";
import { analyzePosting } from "@/lib/analyze";
import { getDb } from "@/lib/db";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  text: z.string().trim().min(40).max(30_000),
  company: z.string().trim().max(120).optional(),
  title: z.string().trim().max(200).optional(),
  sourceUrl: z.string().url().optional(),
  postedAt: z.string().datetime().optional(),
});

export async function POST(req: Request) {
  if (!aiEnabled()) return NextResponse.json({ error: "AI review isn't configured on this deployment." }, { status: 503 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  // AI calls cost money, so unlike the rule engine this endpoint fails closed.
  try {
    const db = await getDb();
    const perUser = await rateLimit(db, clientKey(req, "ai"), 5, 3600);
    const global = await rateLimit(db, "ai:global", Number(process.env.AI_DAILY_LIMIT ?? 200), 86_400);
    if (!perUser.allowed || !global.allowed) {
      const resetIn = !perUser.allowed ? perUser.resetIn : global.resetIn;
      return NextResponse.json(
        { error: `AI review limit reached — try again in ${Math.ceil(resetIn / 60)} min. The rule-based results above don't need AI.` },
        { status: 429, headers: { "retry-after": String(resetIn) } },
      );
    }
  } catch (err) {
    console.error("rate limit unavailable", err);
    return NextResponse.json({ error: "AI review is temporarily unavailable." }, { status: 503 });
  }

  const { text, company, title, sourceUrl, postedAt } = parsed.data;
  // Recompute the rule analysis server-side rather than trusting the client's copy.
  const analysis = analyzePosting(text, { company, title, sourceUrl, postedAt: postedAt ? new Date(postedAt) : undefined });

  try {
    return NextResponse.json(await getSecondOpinion({ text, company, title }, analysis));
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: "The AI service is busy — try again in a minute." }, { status: 429 });
    }
    if (err instanceof Anthropic.APIError) {
      console.error(`Anthropic API error ${err.status}`, err.message);
      return NextResponse.json({ error: "The AI service returned an error." }, { status: 502 });
    }
    console.error(err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "AI review failed." }, { status: 500 });
  }
}
