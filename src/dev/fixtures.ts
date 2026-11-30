import "server-only";
import type { SecondOpinion } from "@/lib/ai";
import { analyzePosting } from "@/lib/analyze";
import type { CheckResult } from "@/lib/check";
import { EXAMPLES } from "@/lib/examples";

/**
 * DEV ONLY. Fixtures for the results screen, built by running the real rule engine
 * over worst-case postings, so signals and evidence are exactly what production would show.
 * Rendered via `?data=worst|empty|one|demo` — see src/dev/data-toggle.tsx.
 */

export type DevDataKey = "demo" | "worst" | "empty" | "one";
export interface DevFixture {
  result: CheckResult;
  ai: SecondOpinion;
}

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);

function build(
  posting: Omit<CheckResult["posting"], "postedAt"> & { postedAt?: Date },
  history: CheckResult["history"],
  ai: SecondOpinion,
): DevFixture {
  const analysis = analyzePosting(posting.text, {
    company: posting.company,
    title: posting.title,
    sourceUrl: posting.sourceUrl,
    postedAt: posting.postedAt,
    history: history.tracked ? history : undefined,
  });
  return { result: { posting: { ...posting, postedAt: posting.postedAt?.toISOString() }, analysis, history }, ai };
}

// A Lever import from a multinational: long title, multi-city location, Turkish/Polish/Arabic
// text, an unbreakable tracking URL, personal + look-alike recruiter emails, emoji, and pasted HTML.
const WORST_TEXT = `🚀 We're hiring! 👩🏽‍💻 Join our İstanbul, Kraków & Đà Nẵng engineering hubs.

Northwind Industries Holdings is expanding its Payments Infrastructure group. Due to high volume we are hiring immediately — limited spots available.

Responsibilities
• Design &amp; operate <b>high-throughput</b> ledger services in Go and Kotlin
• Partner with Risk, Compliance and Treasury across 14 markets
• Mentor engineers in Wrocław, Kraków and Gdańsk

Requirements
• 7+ years of backend experience; Benachrichtigungseinstellungen-style i18n experience a plus
• Fluency in English; Polish, Turkish or Arabic is a bonus — نرحب بالمتقدمين من جميع الخلفيات

Before your first day you will purchase a company-approved laptop from our vendor and we will reimburse you via Zelle. Your onboarding coordinator will contact you on WhatsApp to schedule a text-based interview.

Questions? Email bartholomew.fitzgerald.northwind.recruiting@gmail.com or talent-acquisition.emea-apac@northwind-careers-recruiting.example.com

Apply here: https://jobs.lever.co/northwind-industries-holdings/9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f/apply?lever-source%5B%5D=LinkedIn&utm_campaign=emea_payments_q4_2026_hiring_push&utm_content=senior_backend_engineer_payments_infrastructure

We review applications on a rolling basis and may keep your profile in our talent community for future opportunities.`;

export function buildDevFixtures(): Record<DevDataKey, DevFixture> {
  const demo = EXAMPLES.scam;
  return {
    demo: build(
      { text: demo.text, title: demo.title, company: demo.company, source: "paste" },
      { firstSeen: new Date(), timesSeen: 1, repostCount: 0, similarOpenAtCompany: 0, stillOpen: null, tracked: true },
      {
        verdict: "likely_scam",
        confidence: "high",
        summary: "This posting combines several classic fake-job patterns: a check for equipment, a chat-app interview and a request for your ID.",
        additionalConcerns: [{ title: "Hourly pay is inconsistent", quote: "earn $45/hr", explanation: "$45/hr full-time is far more than $2,500 per week." }],
        disagreements: [],
        questionsToAsk: ["What is your company email address?", "Can we do the interview on a video call?"],
      },
    ),

    worst: build(
      {
        text: WORST_TEXT,
        title: "Senior Software Engineer, Backend (Payments Infrastructure & Ledger Reliability) – Remote, US or Canada",
        company: "Northwind Industries Holdings",
        location: "Kraków, Poland; İstanbul, Türkiye; Đà Nẵng, Vietnam; Remote (EMEA/APAC)",
        source: "lever",
        sourceUrl: "https://jobs.lever.co/northwind-industries-holdings/9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f",
        postedAt: ago(1), // published yesterday
      },
      { firstSeen: ago(412), timesSeen: 1284, repostCount: 7, similarOpenAtCompany: 23, stillOpen: false, tracked: true },
      {
        verdict: "likely_scam",
        confidence: "high",
        summary:
          "The role description reads like a real backend job, but the hiring steps are a well-known equipment-reimbursement scam. Do not buy anything or move the conversation to WhatsApp.",
        additionalConcerns: [
          {
            title: "Apply link doesn't match the contact domain",
            quote: "https://jobs.lever.co/northwind-industries-holdings/9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f/apply?lever-source%5B%5D=LinkedIn&utm_campaign=emea_payments_q4_2026_hiring_push",
            explanation: "The link and the recruiter email point to different organisations.",
          },
          {
            title: "Apply link doesn't match the contact domain",
            quote: "talent-acquisition.emea-apac@northwind-careers-recruiting.example.com",
            explanation: "Same title from the model, different evidence — duplicate titles happen.",
          },
        ],
        disagreements: [
          "“Hiring immediately” is common in legitimate high-volume roles; on its own it shouldn't count for much — but here it sits next to an equipment purchase request, which is what matters.",
        ],
        questionsToAsk: [],
      },
    ),

    // Database unreachable and a clean posting: no warnings, no trust signals, no history.
    empty: build(
      {
        text: "Line Cook. Full-time line cook at a neighborhood restaurant. Pay: $19 - $23 per hour plus tips, paid weekly. Shifts are Wednesday to Sunday evenings. Apply in person on weekday afternoons.",
        source: "paste",
      },
      { firstSeen: new Date(), timesSeen: 0, repostCount: 0, similarOpenAtCompany: 0, stillOpen: null, tracked: false },
      { verdict: "looks_legitimate", confidence: "low", summary: "Short, but nothing concerning.", additionalConcerns: [], disagreements: [], questionsToAsk: ["What are the hours?"] },
    ),

    // Exactly one of everything: one warning, posted today, one repost, one similar listing.
    one: build(
      {
        text: `${EXAMPLES.legit.text}\n\nQuestions? Reach out to J at j@b.test or on WhatsApp.`.replace(
          "Compensation: $135,000 - $165,000 base, plus equity and full benefits.",
          "Competitive compensation.",
        ),
        title: "QA",
        company: "Jo",
        source: "greenhouse",
        sourceUrl: "https://boards.greenhouse.io/jo/jobs/1",
        postedAt: new Date(),
      },
      { firstSeen: new Date(), timesSeen: 1, repostCount: 1, similarOpenAtCompany: 1, stillOpen: true, tracked: true },
      { verdict: "unclear", confidence: "low", summary: "One odd detail.", additionalConcerns: [], disagreements: [], questionsToAsk: ["Why WhatsApp?"] },
    ),
  };
}
