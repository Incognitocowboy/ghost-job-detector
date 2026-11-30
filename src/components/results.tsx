"use client";

import { useMemo, useState } from "react";
import type { Signal, Verdict } from "@/lib/analyze/types";
import type { CheckResult } from "@/lib/check";
import type { SecondOpinion } from "@/lib/ai";
import { Spinner } from "./checker";

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const relFmt = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });
const numFmt = new Intl.NumberFormat("en-US");

function level(score: number): Verdict {
  return score >= 60 ? "high" : score >= 30 ? "caution" : "low";
}

const LEVEL_STYLE: Record<Verdict, { bar: string; soft: string; text: string; label: string }> = {
  high: { bar: "bg-risk", soft: "bg-risk-soft", text: "text-risk", label: "High" },
  caution: { bar: "bg-warn", soft: "bg-warn-soft", text: "text-warn", label: "Caution" },
  low: { bar: "bg-ok", soft: "bg-ok-soft", text: "text-ok", label: "Low" },
};

export function Results({ result, aiEnabled }: { result: CheckResult; aiEnabled: boolean }) {
  const { analysis, posting } = result;
  const risks = analysis.signals.filter((s) => s.kind === "risk");
  const trust = analysis.signals.filter((s) => s.kind === "trust");
  const v = LEVEL_STYLE[analysis.verdict];

  return (
    <section aria-label="Results" className="reveal mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="grid min-w-0 content-start gap-6">
        <div className={`rounded-3xl p-6 ${v.soft}`}>
          <p className={`text-xs font-semibold tracking-wide uppercase ${v.text}`}>{v.label} risk</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-balance">{analysis.headline}</h2>
          {(posting.title || posting.company) && (
            <p className="mt-1 text-sm text-muted">
              {[posting.title, posting.company, posting.location].filter(Boolean).join(" · ")}
            </p>
          )}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Meter label="Scam risk" score={analysis.scamScore} hint="Fraud aimed at your money or identity" />
            <Meter label="Ghost-job risk" score={analysis.ghostScore} hint="Low odds anyone is hiring soon" />
          </div>
        </div>

        {/* Mobile first: on phones the next steps sit right under the verdict, not after the whole posting. */}
        <BeforeYouApply className="lg:hidden" />

        <div>
          <h3 className="mb-3 text-sm font-semibold">
            {risks.length ? `${risks.length} warning sign${risks.length > 1 ? "s" : ""}` : "No warning signs found"}
          </h3>
          <ul className="grid gap-3">
            {risks.map((s, i) => (
              <SignalItem key={s.id} signal={s} index={i} />
            ))}
          </ul>
          {trust.length > 0 && (
            <>
              <h3 className="mt-6 mb-3 text-sm font-semibold">Reassuring signs</h3>
              <ul className="grid gap-3">
                {trust.map((s, i) => (
                  <SignalItem key={s.id} signal={s} index={risks.length + i} />
                ))}
              </ul>
            </>
          )}
        </div>

        {aiEnabled && <SecondOpinionPanel result={result} />}

        <PostingText text={posting.text} signals={analysis.signals} />
      </div>

      <aside className="grid min-w-0 content-start gap-4">
        <HistoryCard result={result} />
        <BeforeYouApply className="hidden lg:block" />
      </aside>
    </section>
  );
}

function BeforeYouApply({ className = "" }: { className?: string }) {
  return (
    <div className={`rounded-2xl border border-border bg-surface p-5 text-sm ${className}`}>
      <h3 className="font-semibold">Before you apply</h3>
      <ul className="mt-3 grid gap-2 text-muted">
        <li>Find the same role on the company&apos;s own careers page.</li>
        <li>Check the recruiter on LinkedIn and that their email matches the company domain.</li>
        <li>Never pay for equipment or training, and never share your SSN or bank details before a signed offer.</li>
      </ul>
      <p className="mt-4 border-t border-border pt-4 text-xs text-muted">
        Think it&apos;s a scam? In the US, report it to the FTC at{" "}
        <a className="underline underline-offset-2 hover:text-fg" href="https://reportfraud.ftc.gov" target="_blank" rel="noreferrer">
          reportfraud.ftc.gov
        </a>
        .
      </p>
    </div>
  );
}

function Meter({ label, score, hint }: { label: string; score: number; hint: string }) {
  const s = LEVEL_STYLE[level(score)];
  return (
    <div className="rounded-2xl bg-surface p-4">
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-medium">{label}</span>
        <span className="font-mono text-2xl font-semibold tabular-nums">
          {score}
          <span className="text-sm text-muted">/100</span>
        </span>
      </div>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2"
        role="meter"
        aria-label={label}
        aria-valuenow={score}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className={`h-full rounded-full ${s.bar} transition-[width] duration-700 ease-out`} style={{ width: `${Math.max(score, 2)}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted">{hint}</p>
    </div>
  );
}

function SignalItem({ signal: s, index }: { signal: Signal; index: number }) {
  const isTrust = s.kind === "trust";
  const tone = isTrust ? "border-l-ok" : s.category === "scam" ? "border-l-risk" : "border-l-ghost";
  return (
    <li className={`reveal rounded-2xl border border-l-4 border-border bg-surface p-4 ${tone}`} style={{ animationDelay: `${index * 40}ms` }}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">{s.title}</p>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
            isTrust ? "bg-ok-soft text-ok" : s.category === "scam" ? "bg-risk-soft text-risk" : "bg-ghost-soft text-ghost"
          }`}
        >
          {isTrust ? "trust" : s.category === "scam" ? "scam" : "ghost job"}
        </span>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-muted">{s.explanation}</p>
      {s.evidence.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {s.evidence.map((e) => (
            <q key={e} className="max-w-full rounded-md bg-surface-2 px-2 py-0.5 font-mono text-xs [overflow-wrap:anywhere]">
              {e}
            </q>
          ))}
        </div>
      )}
    </li>
  );
}

function HistoryCard({ result }: { result: CheckResult }) {
  const { history, posting, analysis } = result;
  const rows: [string, string][] = [];
  if (analysis.stats.ageDays !== null && posting.postedAt) {
    rows.push(["Posted", `${dateFmt.format(new Date(posting.postedAt))} (${relFmt.format(-analysis.stats.ageDays, "day")})`]);
  }
  if (history.tracked) {
    rows.push(["Times checked here", numFmt.format(history.timesSeen)]);
    rows.push(["First checked", dateFmt.format(new Date(history.firstSeen))]);
    if (history.repostCount > 1) rows.push(["Different posted dates", numFmt.format(history.repostCount)]);
    if (history.similarOpenAtCompany > 0) rows.push(["Similar listings at company", numFmt.format(history.similarOpenAtCompany)]);
    if (posting.sourceUrl) rows.push(["Status", history.stillOpen === false ? "Closed by employer" : "Open · re-checked daily"]);
  }

  return (
    <div className="rounded-2xl border border-border bg-surface p-5 text-sm">
      <h3 className="font-semibold">Posting history</h3>
      {history.tracked && history.timesSeen === 1 && (
        <p className="mt-2 text-muted">You&apos;re the first to check this posting. If it gets reposted, the next person will see it here.</p>
      )}
      {!history.tracked && <p className="mt-2 text-muted">History is unavailable right now — results are based on the text only.</p>}
      {rows.length > 0 && (
        <dl className="mt-3 grid gap-2">
          {rows.map(([k, val]) => (
            // Label and value share a line when they fit; at large text sizes the value drops below.
            <div key={k} className="flex flex-wrap justify-between gap-x-4">
              <dt className="text-muted">{k}</dt>
              <dd className="ml-auto text-right font-medium">{val}</dd>
            </div>
          ))}
        </dl>
      )}
      {posting.sourceUrl && (
        <a href={posting.sourceUrl} target="_blank" rel="noreferrer" className="mt-4 inline-block text-accent underline-offset-2 hover:underline">
          View on {posting.source[0].toUpperCase() + posting.source.slice(1)} ↗
        </a>
      )}
    </div>
  );
}

/** Render the posting with every piece of evidence highlighted in place. */
function PostingText({ text, signals }: { text: string; signals: Signal[] }) {
  const segments = useMemo(() => {
    const ranges: { start: number; end: number; signal: Signal }[] = [];
    // Match case-insensitively on the original text. Lowercasing a copy shifts indices:
    // "İ".toLowerCase() is two code units, which offset every highlight after it.
    for (const s of signals) {
      for (const e of s.evidence) {
        const re = new RegExp(e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
        for (const m of text.matchAll(re)) {
          ranges.push({ start: m.index, end: m.index + m[0].length, signal: s });
        }
      }
    }
    ranges.sort((a, b) => a.start - b.start || b.end - a.end);
    const out: { text: string; signal?: Signal }[] = [];
    let pos = 0;
    for (const r of ranges) {
      if (r.start < pos) continue; // skip overlaps
      if (r.start > pos) out.push({ text: text.slice(pos, r.start) });
      out.push({ text: text.slice(r.start, r.end), signal: r.signal });
      pos = r.end;
    }
    if (pos < text.length) out.push({ text: text.slice(pos) });
    return out;
  }, [text, signals]);

  const marked = segments.some((s) => s.signal);
  return (
    <details className="group rounded-2xl border border-border bg-surface" open={marked}>
      <summary className="cursor-pointer list-none p-4 text-sm font-semibold select-none">
        <span className="inline-block transition-transform group-open:rotate-90">›</span> The posting{marked ? ", with flagged text highlighted" : ""}
      </summary>
      <div className="max-h-[28rem] overflow-y-auto border-t border-border p-4 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
        {segments.map((seg, i) =>
          seg.signal ? (
            <mark
              key={i}
              title={seg.signal.title}
              className={`rounded px-0.5 text-fg ${
                seg.signal.kind === "trust" ? "bg-ok-soft" : seg.signal.category === "scam" ? "bg-risk-soft" : "bg-ghost-soft"
              }`}
            >
              {seg.text}
            </mark>
          ) : (
            <span key={i}>{seg.text}</span>
          ),
        )}
      </div>
    </details>
  );
}

const AI_VERDICT: Record<SecondOpinion["verdict"], { label: string; cls: string }> = {
  looks_legitimate: { label: "Looks legitimate", cls: "bg-ok-soft text-ok" },
  unclear: { label: "Unclear", cls: "bg-warn-soft text-warn" },
  likely_ghost_job: { label: "Likely ghost job", cls: "bg-ghost-soft text-ghost" },
  likely_scam: { label: "Likely scam", cls: "bg-risk-soft text-risk" },
};

function SecondOpinionPanel({ result }: { result: CheckResult }) {
  const [state, setState] = useState<{ status: "idle" | "loading" | "error" | "done"; error?: string; data?: SecondOpinion }>({
    status: "idle",
  });

  async function run() {
    setState({ status: "loading" });
    try {
      const { posting } = result;
      const res = await fetch("/api/second-opinion", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: posting.text,
          company: posting.company,
          title: posting.title,
          sourceUrl: posting.sourceUrl,
          postedAt: posting.postedAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "AI review failed.");
      setState({ status: "done", data });
    } catch (err) {
      setState({ status: "error", error: err instanceof Error ? err.message : "AI review failed." });
    }
  }

  if (state.status !== "done") {
    return (
      <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-border p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium">Want a second opinion?</p>
          <p className="text-sm text-muted">Claude reads the posting for red flags the rules can&apos;t catch, and questions to ask the recruiter.</p>
          {state.status === "error" && <p className="mt-2 text-sm text-risk">{state.error}</p>}
        </div>
        <button
          onClick={run}
          disabled={state.status === "loading"}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium transition-[background-color,transform] hover:bg-surface-2 active:scale-[0.97] disabled:opacity-60"
        >
          {state.status === "loading" && <Spinner />}
          {state.status === "loading" ? "Reading…" : "Ask Claude"}
        </button>
      </div>
    );
  }

  const d = state.data!;
  const v = AI_VERDICT[d.verdict];
  return (
    <div className="reveal rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">Claude&apos;s second opinion</h3>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${v.cls}`}>{v.label}</span>
        <span className="text-xs text-muted">{d.confidence} confidence</span>
      </div>
      <p className="mt-2 text-sm leading-relaxed">{d.summary}</p>
      {d.additionalConcerns.length > 0 && (
        <>
          <h4 className="mt-4 text-sm font-medium">Also worth noticing</h4>
          <ul className="mt-2 grid gap-2 text-sm">
            {d.additionalConcerns.map((c, i) => (
              <li key={`${i}-${c.title}`}>
                <span className="font-medium">{c.title}.</span> <span className="text-muted">{c.explanation}</span>
                {c.quote && <q className="mt-1 block font-mono text-xs text-muted [overflow-wrap:anywhere]">{c.quote}</q>}
              </li>
            ))}
          </ul>
        </>
      )}
      {d.disagreements.length > 0 && (
        <>
          <h4 className="mt-4 text-sm font-medium">Where the rules may be wrong</h4>
          <ul className="mt-2 list-disc pl-5 text-sm text-muted">
            {d.disagreements.map((x, i) => (
              <li key={`${i}-${x}`}>{x}</li>
            ))}
          </ul>
        </>
      )}
      {d.questionsToAsk.length > 0 && (
        <>
          <h4 className="mt-4 text-sm font-medium">Questions to ask the recruiter</h4>
          <ol className="mt-2 list-decimal pl-5 text-sm text-muted">
            {d.questionsToAsk.map((q, i) => (
              <li key={`${i}-${q}`}>{q}</li>
            ))}
          </ol>
        </>
      )}
      <p className="mt-4 text-xs text-muted">AI can be wrong. Treat this as one more input, not a verdict.</p>
    </div>
  );
}
