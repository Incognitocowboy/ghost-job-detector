import { describe, expect, it } from "vitest";
import { analyzePosting, combine } from ".";
import { EXAMPLES } from "../examples";
import { hammingDistance, simhash, companyKey, htmlToText } from "./text";

const NOW = new Date("2026-11-30T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
const ids = (a: ReturnType<typeof analyzePosting>) => a.signals.map((s) => s.id);

describe("analyzePosting — examples", () => {
  it("flags the scam example as high scam risk with the expected reasons", () => {
    const e = EXAMPLES.scam;
    const a = analyzePosting(e.text, { company: e.company, now: NOW });
    expect(a.verdict).toBe("high");
    expect(a.scamScore).toBeGreaterThanOrEqual(90);
    expect(ids(a)).toEqual(
      expect.arrayContaining([
        "upfront-payment",
        "check-or-payment-app",
        "chat-app-interview",
        "sensitive-info",
        "free-email-contact",
        "too-good-to-be-true",
        "urgency",
      ]),
    );
  });

  it("flags the ghost example as a ghost job, not a scam", () => {
    const e = EXAMPLES.ghost;
    const a = analyzePosting(e.text, { company: e.company, postedAt: daysAgo(e.postedDaysAgo), now: NOW });
    expect(a.verdict).toBe("high");
    expect(a.ghostScore).toBeGreaterThan(a.scamScore);
    expect(ids(a)).toEqual(expect.arrayContaining(["stale-posting", "evergreen-language", "no-pay-range"]));
    expect(a.stats.ageDays).toBe(150);
  });

  it("rates the legitimate example low risk", () => {
    const e = EXAMPLES.legit;
    const a = analyzePosting(e.text, {
      company: e.company,
      sourceUrl: e.sourceUrl,
      postedAt: daysAgo(e.postedDaysAgo),
      now: NOW,
    });
    expect(a.verdict).toBe("low");
    expect(a.scamScore).toBeLessThan(10);
    expect(a.ghostScore).toBeLessThan(10);
    expect(ids(a)).toEqual(expect.arrayContaining(["official-ats", "pay-range", "interview-process"]));
  });
});

describe("individual rules", () => {
  const filler = " We build software for hospitals and our team works across product, design and engineering.".repeat(10);

  it("returns exact evidence snippets from the text", () => {
    const a = analyzePosting(`Please contact us on WhatsApp to schedule.${filler}`);
    const s = a.signals.find((x) => x.id === "chat-app-interview");
    expect(s?.evidence).toEqual(["WhatsApp"]);
  });

  it("ignores scam phrases inside an employer's anti-fraud disclaimer", () => {
    const disclaimer =
      "Beware of recruitment fraud. Our recruiters will never ask you to purchase equipment, deposit a check, or provide your bank account details.\n" +
      "If someone asks you to pay a training fee, it is a scam.";
    const a = analyzePosting(`${filler}\n${disclaimer}`);
    expect(ids(a)).not.toEqual(expect.arrayContaining(["upfront-payment"]));
    expect(ids(a)).not.toContain("check-or-payment-app");
    expect(ids(a)).not.toContain("sensitive-info");
    // ...but the same request outside a warning still fires.
    expect(ids(analyzePosting(`${filler}\nYou will purchase equipment from our vendor.`))).toContain("upfront-payment");
  });

  it("detects a company/email domain mismatch but not a matching domain", () => {
    const bad = analyzePosting(`Email jobs@acme-careers-hr.net to apply.${filler}`, { company: "Globex Corporation" });
    expect(ids(bad)).toContain("domain-mismatch");
    const good = analyzePosting(`Email jobs@globex.com to apply.${filler}`, { company: "Globex Corporation" });
    expect(ids(good)).not.toContain("domain-mismatch");
  });

  it("scales the age penalty with posting age", () => {
    const weightAt = (days: number) =>
      analyzePosting(filler, { postedAt: daysAgo(days), now: NOW }).signals.find((s) => s.id === "stale-posting")?.weight;
    expect(weightAt(10)).toBeUndefined();
    expect(weightAt(35)).toBe(0.25);
    expect(weightAt(70)).toBe(0.5);
    expect(weightAt(200)).toBe(0.7);
  });

  it("uses posting history for repost and first-seen signals", () => {
    const a = analyzePosting(filler, {
      now: NOW,
      history: { firstSeen: daysAgo(100), timesSeen: 12, repostCount: 3, similarOpenAtCompany: 7, stillOpen: true },
    });
    expect(ids(a)).toEqual(expect.arrayContaining(["reposted", "seen-for-months", "duplicate-listings"]));
  });

  it("does not flag 'no pay range' when a salary is present", () => {
    expect(ids(analyzePosting(`Salary: $90,000 - $110,000.${filler}`))).not.toContain("no-pay-range");
    expect(ids(analyzePosting(filler))).toContain("no-pay-range");
  });
});

describe("combine", () => {
  it("is a noisy-OR of risk signals, dampened by trust signals", () => {
    const sig = (weight: number, kind: "risk" | "trust" = "risk") => ({
      id: "x", category: "scam" as const, kind, weight, title: "", explanation: "", evidence: [],
    });
    expect(combine([], "scam")).toBe(0);
    expect(combine([sig(0.5), sig(0.5)], "scam")).toBe(75);
    expect(combine([sig(0.5), sig(0.5), sig(0.5, "trust")], "scam")).toBe(38);
  });
});

describe("fingerprinting", () => {
  it("puts near-duplicate reposts within a few bits and unrelated postings far apart", () => {
    const a = EXAMPLES.ghost.text;
    const repost = a.replace("growing team", "rapidly growing team").replace("5+ years", "6+ years");
    const near = hammingDistance(simhash(a), simhash(repost));
    const far = hammingDistance(simhash(a), simhash(EXAMPLES.legit.text));
    expect(near).toBeLessThanOrEqual(10);
    expect(far).toBeGreaterThan(18);
  });

  it("normalizes company names", () => {
    expect(companyKey("Acme Corp, Inc.")).toBe("acme");
    expect(companyKey("Procter & Gamble Co.")).toBe("procterandgamble");
  });

  it("turns ATS HTML into readable text", () => {
    expect(htmlToText("&lt;p&gt;Hello &amp;amp; welcome&lt;/p&gt;&lt;ul&gt;&lt;li&gt;One&lt;/li&gt;&lt;/ul&gt;")).toBe("Hello & welcome\n• One");
  });
});
