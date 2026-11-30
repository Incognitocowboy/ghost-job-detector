# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences, served equally:

- **Job seekers** in the middle of a search, often stressed and sometimes vulnerable to scams. They usually check a posting **on their phone**, right after a recruiter texts or emails a link or while scrolling a job app. Their job: decide quickly whether a posting is safe and worth their time, and know what to do next.
- **Recruiters and hiring managers** reviewing this as a portfolio project. They judge whether it solves a real problem, whether the reasoning is sound, and how well it is built.

## Product Purpose

Ghost Job Detector checks a job posting for scam warning signs (fraud aimed at money or identity) and ghost-job patterns (listings with no real intent to hire soon). Success means a job seeker understands the verdict, the reasons behind it, and their next step within seconds, without needing to trust a black box.

## Positioning

- Every flag is explainable: a named rule, a plain-English reason, and the exact text that triggered it, highlighted in the posting.
- Memory across checks: postings are fingerprinted (SimHash), so reposts with small edits and new dates are recognized, which a single page view cannot do.
- Real publish dates and daily open/closed checks for Greenhouse, Lever and Ashby postings via their official public APIs.
- AI (Claude) is an optional second opinion beside the rule-based result, never a replacement for it.

## Operating Context

- Input: pasted job text (from LinkedIn, Indeed, email, anywhere), with optional company, title and posted date; or a Greenhouse, Lever or Ashby link.
- Free, no accounts. Deployed on Vercel. Stores only posting fingerprints and public metadata; IPs are hashed for rate limiting.

## Capabilities and Constraints

- Two independent 0–100 scores: scam risk and ghost-job risk, combined from weighted signals (noisy-OR, dampened by trust signals). Verdict levels: low (<30), caution (30–59), high (≥60).
- About 20 rules; history-based signals (reposts, first seen, duplicate listings, closed by employer).
- The AI second opinion only appears when an Anthropic API key is configured, and is rate-limited.
- LinkedIn and Indeed links cannot be imported (their terms forbid scraping); those must be pasted.
- Open product decisions (not yet made): headline wording when both scores are high; whether the official job-board signal may reduce a strong scam score; how much a very short posting should count; how a score of 0 is drawn.

## Brand Commitments

- Name: Ghost Job Detector.
- Voice: **calm and protective**, like a knowledgeable friend. Clear about danger, never alarmist, and always says what to do next.
- Not legal advice; always point people to verify on the company's own careers page.

## Evidence on Hand

- Built-in example postings (scam, ghost job, legitimate) in `src/lib/examples.ts`.
- No real user counts, testimonials or press. Never fabricate them; the homepage counter shows only real database totals.

## Product Principles

1. The answer first, the evidence right behind it: verdict, reasons, next step.
2. Every claim traceable to text the user can see.
3. Protect without scaring: name the risk plainly and give a concrete action.
4. Honest about uncertainty: heuristics, not guarantees.

## Accessibility & Inclusion

- Phone-first; must work at 320px wide and at 200% zoom.
- Verdicts must never rely on color alone.
- Respect reduced-motion preferences.
