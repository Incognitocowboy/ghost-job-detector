import { NextResponse } from "next/server";
import { CheckError, CheckRequestSchema, runCheck } from "@/lib/check";
import { getDb } from "@/lib/db";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = CheckRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  }

  try {
    const limit = await rateLimit(await getDb(), clientKey(req, "check"), 30, 60);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many checks — try again in ${limit.resetIn}s.` },
        { status: 429, headers: { "retry-after": String(limit.resetIn) } },
      );
    }
  } catch (err) {
    console.error("rate limit unavailable", err); // fail open: the rule engine is cheap
  }

  try {
    return NextResponse.json(await runCheck(parsed.data));
  } catch (err) {
    if (err instanceof CheckError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error(err);
    return NextResponse.json({ error: "Something went wrong analyzing that posting." }, { status: 500 });
  }
}
