# Ghost Job Detector

**Is this job real?** Paste a job posting, or a Greenhouse, Lever or Ashby link, and get a scam-risk score and a ghost-job score. Every flag comes with a plain-English reason and the exact text that triggered it.

> 🔗 **Live demo:** [ghost-job-detector-app.vercel.app](https://ghost-job-detector-app.vercel.app) · 🎥 _add a 30-second GIF here_

Job seekers lose money to fake recruiters and time to listings that were never going to be filled. Job boards show you one page at a time, so they can't tell you that a posting has been reposted four times since June. This app remembers.

## Features

- **20 explainable rules** for scam patterns (upfront fees, fake checks, chat-app interviews, requests for your SSN, mismatched email domains) and ghost-job patterns (stale postings, talent-pool language, missing pay range).
- **Inline evidence highlighting:** flagged phrases are highlighted in the posting itself.
- **Repost detection:** postings are fingerprinted with a 64-bit SimHash. A repost with an edited sentence and a new date still matches the original.
- **Official job-board import:** reads the real publish date from the Greenhouse, Lever and Ashby public APIs.
- **Daily follow-up:** a Vercel Cron job re-checks imported postings and records when employers close them.
- **Optional AI second opinion:** Claude reviews the posting *alongside* the rule results. It flags what regexes miss and calls out likely false positives, returning schema-validated structured output.
- **No accounts, no personal data:** only posting fingerprints are stored. IPs are hashed for rate limiting.

## Architecture

```
Next.js App Router (TypeScript, Tailwind)
│
├─ POST /api/check ──► ATS import (Greenhouse / Lever / Ashby)
│                      │
│                      ├─► SimHash fingerprint ─► Postgres: find near-duplicate (bit_count(a # b) ≤ 8)
│                      ├─► Rule engine (pure functions, unit-tested) + posting history
│                      └─► record sighting
│
├─ POST /api/second-opinion ─► Claude (structured output, per-IP + global daily rate limits)
└─ GET  /api/cron/recheck  ─► daily: re-fetch tracked postings, mark closed ones
```

| Layer | Choice | Why |
|---|---|---|
| Database | Postgres on **Neon** in production, **PGlite** (Postgres in WASM) locally | Same SQL everywhere, and `npm run dev` needs no setup |
| ORM / migrations | Drizzle | Typed SQL, plain-SQL migrations in `drizzle/` |
| Scoring | Noisy-OR combination of weighted signals | Two 50% signals give 75%, not 100%, and every point traces back to a listed reason |
| AI | Claude API via `@anthropic-ai/sdk`, Zod-validated structured output | The AI adds judgment but never replaces the explainable score |
| Rate limiting | One atomic Postgres upsert (fixed window) | No extra Redis service to run |

## Interesting problems

**1. Real employers write like scammers.** Running the rules on a real Airbnb posting flagged "purchase equipment", "cash a check" and "bank account details" as scam signals. The posting was warning applicants that Airbnb would *never* ask for those things. Scam rules now look at the whole sentence around each match and skip warnings and negations, and a regression test covers this case. (`src/lib/analyze/rules.ts` → `isWarningContext`)

**2. Detecting reposts without exact matches.** Reposts change dates, locations and a sentence or two, so hashing the text doesn't work. Each posting gets a SimHash over word 3-grams. Near-duplicates differ by a few bits, and Postgres finds them with `bit_count((simhash # $1)::bit(64))`. Tests confirm that an edited repost lands within 10 bits and an unrelated posting lands more than 18 bits away. (`src/lib/analyze/text.ts`, `src/lib/db/history.ts`)

**3. Getting job data legally.** LinkedIn and Indeed forbid scraping. Greenhouse, Lever and Ashby publish official, unauthenticated job-board APIs that companies opt into, so link import is limited to those. Pasting covers everything else.

**4. Keeping a public AI endpoint affordable.** The rule engine is free and fails open. The AI endpoint fails *closed*: 5 requests per IP per hour, a global daily cap (`AI_DAILY_LIMIT`), and the server recomputes the rule analysis instead of trusting the client's copy.

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000, with a local PGlite database in ./.pglite
npm test           # 25 unit + database integration tests (Vitest, real Postgres via PGlite)
```

Copy `.env.example` to `.env.local` to set optional values. Set `ANTHROPIC_API_KEY` to turn on the "Ask Claude" button.

## Deploy to Vercel

1. Push this repo to GitHub and import it in Vercel.
2. Add a **Neon** Postgres database from the Vercel Marketplace. This sets `DATABASE_URL`.
3. Set `CRON_SECRET` (any long random string) and, optionally, `ANTHROPIC_API_KEY`.
4. Deploy. The `vercel-build` script applies migrations, then builds. `vercel.json` schedules the daily re-check.

Without `DATABASE_URL` the deployment still works, using an in-memory database, but history resets whenever the server restarts.

## Project layout

```
src/lib/analyze/   rule engine, SimHash, scoring (pure, no I/O)
src/lib/ats.ts     Greenhouse / Lever / Ashby importers
src/lib/db/        Drizzle schema, Neon/PGlite client, history queries
src/lib/check.ts   orchestrates import → history → analysis → record
src/lib/ai.ts      Claude second opinion
src/app/api/       route handlers (check, second-opinion, cron)
src/components/    form, results, highlighting
```

## Limitations

- The rules are heuristics. A clean result is not a guarantee, so always verify on the company's own careers page.
- Ghost-job signals get stronger as more people use the app, because history drives repost detection.
- Pay-range and posting-age norms are US-centric.
