"use client";

import { useRef, useState } from "react";
import type { CheckResult } from "@/lib/check";
import { EXAMPLES, type ExampleKey } from "@/lib/examples";
import { DataToggle, useDevData } from "@/dev/data-toggle";
import type { DevDataKey, DevFixture } from "@/dev/fixtures";
import { Results } from "./results";

type Mode = "paste" | "link";

function isoDaysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

export function Checker({
  aiEnabled,
  devFixtures,
}: {
  aiEnabled: boolean;
  /** Only passed in development; powers the worst-case data toggle. */
  devFixtures?: Record<DevDataKey, DevFixture>;
}) {
  const dev = useDevData(devFixtures);
  const [mode, setMode] = useState<Mode>("paste");
  const [text, setText] = useState("");
  const [company, setCompany] = useState("");
  const [title, setTitle] = useState("");
  const [postedAt, setPostedAt] = useState("");
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [runId, setRunId] = useState(0);
  const resultsRef = useRef<HTMLDivElement>(null);

  function loadExample(key: ExampleKey) {
    const e = EXAMPLES[key];
    setMode("paste");
    setText(e.text);
    setCompany(e.company);
    setTitle(e.title);
    setPostedAt("postedDaysAgo" in e ? isoDaysAgo(e.postedDaysAgo) : "");
    setError(null);
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const body =
        mode === "link"
          ? { url }
          : { text, company: company || undefined, title: title || undefined, postedAt: postedAt || undefined };
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setResult(data);
      setRunId((n) => n + 1); // remount results so the AI panel resets for each new check
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  const canSubmit = mode === "link" ? url.trim().length > 10 : text.trim().length >= 40;
  const inputCls =
    "w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-[15px] outline-none transition-shadow placeholder:text-muted/70 focus:border-accent focus:ring-4 focus:ring-accent/15";

  return (
    <>
      <form onSubmit={submit} className="rounded-3xl border border-border bg-surface p-4 shadow-sm sm:p-6">
        <div role="tablist" aria-label="Input type" className="inline-flex rounded-xl bg-surface-2 p-1 text-sm">
          {(
            [
              ["paste", "Paste description"],
              ["link", "Job board link"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`rounded-lg px-3.5 py-1.5 font-medium transition-colors ${
                mode === m ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "paste" ? (
          <div className="mt-4 grid gap-3">
            <label className="sr-only" htmlFor="posting">
              Job description
            </label>
            <textarea
              id="posting"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={9}
              placeholder="Paste the full job description — from LinkedIn, Indeed, an email, anywhere."
              className={`${inputCls} resize-y leading-relaxed`}
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Company" hint="Improves email checks">
                <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Acme Inc." className={inputCls} />
              </Field>
              <Field label="Job title">
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Data Analyst" className={inputCls} />
              </Field>
              <Field label="Date posted" hint="If the site shows it">
                <input
                  type="date"
                  value={postedAt}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setPostedAt(e.target.value)}
                  className={inputCls}
                />
              </Field>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <label className="sr-only" htmlFor="url">
              Job board link
            </label>
            <input
              id="url"
              type="url"
              inputMode="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://boards.greenhouse.io/company/jobs/1234567"
              className={inputCls}
            />
            <p className="mt-2 text-sm text-muted">
              Works with Greenhouse, Lever and Ashby links — we read the posting and its real publish date from the
              employer&apos;s job board, then re-check it daily. LinkedIn and Indeed don&apos;t allow this, so paste those instead.
            </p>
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Try an example:</span>
            {(Object.keys(EXAMPLES) as ExampleKey[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => loadExample(k)}
                className="rounded-full border border-border px-3 py-1 text-muted transition-colors hover:border-fg/30 hover:text-fg"
              >
                {k === "scam" ? "Scam" : k === "ghost" ? "Ghost job" : "Legit"}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={!canSubmit || loading}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-accent px-6 font-medium text-accent-fg transition-[opacity,transform] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {loading && <Spinner />}
            {loading ? "Checking…" : "Check posting"}
          </button>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-risk-soft px-4 py-3 text-sm text-fg">
            {error}
          </p>
        )}
      </form>

      <div ref={resultsRef} className="scroll-mt-6">
        {dev.fixture ? (
          <Results key={`dev-${dev.key}`} result={dev.fixture.result} aiEnabled />
        ) : (
          result && <Results key={runId} result={result} aiEnabled={aiEnabled} />
        )}
      </div>
      {devFixtures && <DataToggle value={dev.key} onChange={dev.select} />}
    </>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="flex items-baseline justify-between gap-2">
        <span className="font-medium">{label}</span>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export function Spinner() {
  return <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />;
}
