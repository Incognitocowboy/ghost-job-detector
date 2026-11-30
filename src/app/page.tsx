import Link from "next/link";
import { Checker } from "@/components/checker";
import { aiEnabled } from "@/lib/ai";
import { getSiteStats } from "@/lib/stats";

export const dynamic = "force-dynamic";

const fmt = new Intl.NumberFormat("en-US");
const plural = new Intl.PluralRules("en-US");
const count = (n: number, noun: string) => `${fmt.format(n)} ${plural.select(n) === "one" ? noun : `${noun}s`}`;

export default async function Home() {
  const stats = await getSiteStats();

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 pt-6 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span aria-hidden className="grid size-7 place-items-center rounded-lg bg-fg text-bg">
            <svg viewBox="0 0 24 24" className="size-4" fill="currentColor">
              <path d="M12 2a8 8 0 0 0-8 8v11.2a.8.8 0 0 0 1.3.6l1.9-1.5 1.9 1.5a.8.8 0 0 0 1 0L12 20.3l1.9 1.5a.8.8 0 0 0 1 0l1.9-1.5 1.9 1.5a.8.8 0 0 0 1.3-.6V10a8 8 0 0 0-8-8Zm-3 10a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm6 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z" />
            </svg>
          </span>
          Ghost Job Detector
        </Link>
        <a href="#how-it-works" className="text-sm text-muted hover:text-fg">
          How it works
        </a>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-24 sm:px-6">
        <section className="pt-14 pb-8 sm:pt-20">
          <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Is this job real?
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-muted text-pretty">
            Check a posting for scam warning signs and ghost-job patterns before you spend an evening on a cover letter — or
            hand over your bank details. Every flag comes with the exact text that triggered it.
          </p>
          {stats && stats.checks > 0 && (
            <p className="mt-5 font-mono text-xs text-muted">
              {count(stats.checks, "check")} · {count(stats.postings, "posting")} tracked · {fmt.format(stats.flagged)} flagged high‑risk
            </p>
          )}
        </section>

        <Checker
          aiEnabled={aiEnabled()}
          devFixtures={process.env.NODE_ENV === "development" ? (await import("@/dev/fixtures")).buildDevFixtures() : undefined}
        />

        <HowItWorks />
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-8 text-sm text-muted sm:flex-row sm:justify-between sm:px-6">
          <p>A free tool, not legal advice. Always verify a role on the company&apos;s own careers page.</p>
          <p>We store a fingerprint of each posting to detect reposts — never your identity.</p>
        </div>
      </footer>
    </div>
  );
}

function HowItWorks() {
  const steps = [
    {
      title: "Rules you can read",
      body: "20 transparent checks look for the patterns behind most job scams (upfront fees, fake checks, chat-app interviews, requests for your SSN) and ghost jobs (stale postings, talent-pool language). Each one has a weight; scores combine them so two moderate flags don't add up to certainty.",
    },
    {
      title: "Disclaimers aren't red flags",
      body: "Many real employers warn applicants that they'll never ask for money or bank details. Scam rules skip sentences that are warnings, so a responsible employer isn't penalised for being responsible.",
    },
    {
      title: "Memory across checks",
      body: "Each posting is fingerprinted with a 64-bit SimHash. A repost with a tweaked sentence and a new date lands within a few bits of the original, so we can tell you it has been reposted — which a single page view never could.",
    },
    {
      title: "Daily follow-up",
      body: "Postings imported from Greenhouse, Lever or Ashby are re-checked every day against the employer's own job board, so we learn which roles get filled and which stay open for months.",
    },
  ];
  return (
    <section id="how-it-works" className="mt-24 scroll-mt-8">
      <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {steps.map((s) => (
          <div key={s.title} className="rounded-2xl border border-border bg-surface p-5">
            <h3 className="font-medium">{s.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
