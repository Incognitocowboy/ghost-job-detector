import { RULES } from "./rules";
import { wordCount } from "./text";
import type { Analysis, PostingContext, Signal, SignalCategory, Verdict } from "./types";

export * from "./types";

/**
 * Combine independent risk signals with a "noisy-OR": each signal is treated as an
 * independent chance the posting is bad, so two 50% signals give 75%, not 100%.
 * Trust signals then scale the result down. This keeps scores explainable — every
 * point traces back to a listed signal.
 */
export function combine(signals: Signal[], category: SignalCategory): number {
  const risk = signals.filter((s) => s.category === category && s.kind === "risk");
  const trust = signals.filter((s) => s.category === category && s.kind === "trust");
  const p = 1 - risk.reduce((acc, s) => acc * (1 - s.weight), 1);
  const dampen = trust.reduce((acc, s) => acc * (1 - s.weight), 1);
  return Math.round(p * dampen * 100);
}

function verdictFor(scam: number, ghost: number): Verdict {
  const worst = Math.max(scam, ghost);
  if (worst >= 60) return "high";
  if (worst >= 30) return "caution";
  return "low";
}

function headlineFor(scam: number, ghost: number, verdict: Verdict): string {
  if (verdict === "low") return "No major red flags found";
  if (scam >= ghost) return verdict === "high" ? "Likely scam — do not share personal info or money" : "Some scam warning signs";
  return verdict === "high" ? "Likely a ghost job — low odds anyone is hiring" : "Some ghost-job warning signs";
}

export function analyzePosting(text: string, ctx: PostingContext = {}): Analysis {
  const now = ctx.now ?? new Date();
  const ageDays = ctx.postedAt ? Math.max(0, Math.floor((now.getTime() - ctx.postedAt.getTime()) / 86_400_000)) : null;
  const input = { text, ctx: { ...ctx, now }, ageDays };

  const signals = RULES.map((rule) => rule(input))
    .filter((s): s is Signal => s !== null)
    .sort((a, b) => (a.kind === b.kind ? b.weight - a.weight : a.kind === "risk" ? -1 : 1));

  const scamScore = combine(signals, "scam");
  const ghostScore = combine(signals, "ghost");
  const verdict = verdictFor(scamScore, ghostScore);

  return {
    scamScore,
    ghostScore,
    verdict,
    headline: headlineFor(scamScore, ghostScore, verdict),
    signals,
    stats: { wordCount: wordCount(text), ageDays },
  };
}
