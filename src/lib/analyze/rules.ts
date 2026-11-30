import type { PostingContext, Signal } from "./types";
import { companyKey, extractEmails, isFreeEmailDomain, wordCount } from "./text";

export interface RuleInput {
  text: string;
  ctx: PostingContext;
  ageDays: number | null;
}

export type Rule = (input: RuleInput) => Signal | null;

/**
 * Many real employers include an anti-fraud notice: "We will never ask you to pay for
 * equipment or share your bank details." Those sentences contain exactly the phrases
 * scam rules look for, so a match inside a warning/negated sentence doesn't count.
 */
const WARNING_CUE = /\b(?:never|not|won'?t|don'?t|doesn'?t|do not|does not|will not|no legitimate|beware|scams?|fraud\w*|phishing|impersonat\w*)\b|n't\b/i;

function sentenceAround(text: string, index: number, length: number): string {
  const before = text.slice(0, index);
  const start = Math.max(before.lastIndexOf("."), before.lastIndexOf("!"), before.lastIndexOf("?"), before.lastIndexOf("\n")) + 1;
  const rest = text.slice(index + length);
  const endRel = rest.search(/[.!?\n]/);
  return text.slice(start, endRel === -1 ? text.length : index + length + endRel);
}

export function isWarningContext(text: string, index: number, length: number): boolean {
  return WARNING_CUE.test(sentenceAround(text, index, length));
}

/** Returns up to `max` distinct matched snippets (exact text from the posting). */
function findAll(text: string, patterns: RegExp[], max = 3, skipWarnings = false): string[] {
  const out: string[] = [];
  for (const p of patterns) {
    const re = new RegExp(p.source, p.flags.includes("g") ? p.flags : p.flags + "g");
    for (const m of text.matchAll(re)) {
      if (skipWarnings && isWarningContext(text, m.index, m[0].length)) continue;
      const snippet = m[0].trim();
      if (snippet && !out.some((o) => o.toLowerCase() === snippet.toLowerCase())) out.push(snippet);
      if (out.length >= max) return out;
    }
  }
  return out;
}

function patternRule(
  base: Omit<Signal, "evidence">,
  patterns: RegExp[],
): Rule {
  return ({ text }) => {
    // Scam rules ignore anti-fraud disclaimers; ghost/trust rules take text at face value.
    const evidence = findAll(text, patterns, 3, base.category === "scam" && base.kind === "risk");
    return evidence.length ? { ...base, evidence } : null;
  };
}

// ───────────────────────── Scam signals ─────────────────────────

const upfrontPayment = patternRule(
  {
    id: "upfront-payment",
    category: "scam",
    kind: "risk",
    weight: 0.85,
    title: "Asks you to pay something",
    explanation:
      "Legitimate employers never charge for training, equipment, background checks or 'starter kits'. This is the single most common job-scam pattern.",
  },
  [
    /\b(?:pay|purchase|buy)\b[^.\n]{0,40}\b(?:equipment|training|starter kit|software|certification|background check|uniform)\b/i,
    /\b(?:registration|processing|application|onboarding|training)\s+fee\b/i,
  ],
);

const checkOrPaymentApps = patternRule(
  {
    id: "check-or-payment-app",
    category: "scam",
    kind: "risk",
    weight: 0.8,
    title: "Checks, crypto, gift cards or payment apps",
    explanation:
      "Fake-check scams send you a check for 'equipment', ask you to forward part of it, then the check bounces. Crypto, gift cards and Zelle/Cash App payments are untraceable.",
  },
  [
    /\b(?:deposit|cash|mail|send|receive|issue)\b[^.\n]{0,30}\bchecks?\b/i,
    /\b(?:bitcoin|crypto(?:currency)?|usdt|gift ?cards?|zelle|cash ?app|venmo|wire transfer|western union)\b/i,
  ],
);

const moneyMule = patternRule(
  {
    id: "money-mule",
    category: "scam",
    kind: "risk",
    weight: 0.9,
    title: "Reshipping or 'payment processing' role",
    explanation:
      "Jobs that ask you to receive packages and reship them, or move money through your own bank account, are usually money-laundering or stolen-goods schemes — and can make you legally liable.",
  },
  [
    /\b(?:re-?ship(?:ping)?|package (?:forwarding|inspector|handler)|forward(?:ing)? (?:packages|parcels))\b/i,
    /\b(?:payment|funds?) (?:processing|transfer) (?:agent|coordinator|assistant)\b/i,
    /\bthrough your (?:own |personal )?bank account\b/i,
  ],
);

const offPlatformInterview = patternRule(
  {
    id: "chat-app-interview",
    category: "scam",
    kind: "risk",
    weight: 0.7,
    title: "Interview over a chat app",
    explanation:
      "Real companies interview by video or phone. Scammers move you to Telegram, WhatsApp, Signal or text chat where they can impersonate a recruiter.",
  },
  [
    /\b(?:telegram|whatsapp|signal app|wickr|google hangouts|kik)\b/i,
    /\b(?:text|chat)[- ]based interview\b/i,
    /\binterview (?:will be )?(?:conducted )?(?:via|over|on) (?:text|chat|instant messag\w*)\b/i,
  ],
);

const sensitiveInfo = patternRule(
  {
    id: "sensitive-info",
    category: "scam",
    kind: "risk",
    weight: 0.75,
    title: "Asks for sensitive personal info up front",
    explanation:
      "Your SSN, bank details or ID photos are only needed after a signed offer, through an HR system — never in an application or by email.",
  },
  [
    /\b(?:ssn|social security (?:number|no\.?)|bank (?:account|routing) (?:number|details|info\w*)|driver'?s licen[cs]e (?:photo|copy|picture)|copy of (?:your )?(?:id|passport))\b/i,
  ],
);

const tooGoodToBeTrue = patternRule(
  {
    id: "too-good-to-be-true",
    category: "scam",
    kind: "risk",
    weight: 0.45,
    title: "Too-good-to-be-true pay language",
    explanation:
      "'Earn $X weekly', guaranteed income and high pay with no experience required are classic lures.",
  },
  [
    /\bearn (?:up to )?\$\s?[\d,]+(?:\.\d+)?\s*(?:k\b)?\s*(?:per|a|\/|every)\s*(?:day|week|wk)\b/i,
    /\b(?:guaranteed|unlimited) (?:income|earnings|pay)\b/i,
    /\bno (?:prior )?experience (?:necessary|needed|required)\b[^.\n]{0,80}\$\s?\d{2,3}(?:\.\d+)?\s*(?:\/|per)\s*(?:hr|hour)/i,
  ],
);

const urgency = patternRule(
  {
    id: "urgency",
    category: "scam",
    kind: "risk",
    weight: 0.25,
    title: "Pressure to act fast",
    explanation: "Artificial urgency ('limited spots', 'respond within 24 hours') discourages you from checking the company out.",
  },
  [
    /\b(?:limited (?:spots|positions|slots)|act (?:now|fast)|respond within \d+ hours|immediate(?:ly)? hir(?:e|ing)|hiring immediately|urgent(?:ly)? hiring)\b/i,
  ],
);

const freeEmailContact: Rule = ({ text, ctx }) => {
  const free = extractEmails(text).filter((e) => isFreeEmailDomain(e.split("@")[1]));
  if (!free.length) return null;
  return {
    id: "free-email-contact",
    category: "scam",
    kind: "risk",
    weight: ctx.company ? 0.6 : 0.45,
    title: "Contact address is a personal email",
    explanation: `Recruiters at real companies use their company's domain${ctx.company ? ` (something @${companyKey(ctx.company)}.com)` : ""}, not Gmail or Outlook.`,
    evidence: free.slice(0, 3),
  };
};

const domainMismatch: Rule = ({ text, ctx }) => {
  if (!ctx.company) return null;
  const key = companyKey(ctx.company);
  if (key.length < 3) return null;
  const corporate = extractEmails(text).filter((e) => !isFreeEmailDomain(e.split("@")[1]));
  const mismatched = corporate.filter((e) => {
    const domain = e.split("@")[1].replace(/[^a-z0-9]/g, "");
    return !domain.includes(key) && !key.includes(domain.slice(0, Math.max(4, key.length - 2)));
  });
  if (!mismatched.length) return null;
  return {
    id: "domain-mismatch",
    category: "scam",
    kind: "risk",
    weight: 0.5,
    title: "Email domain doesn't match the company",
    explanation: `The posting is for ${ctx.company}, but asks you to contact an unrelated domain. Scammers register look-alike domains to impersonate real employers.`,
    evidence: mismatched.slice(0, 3),
  };
};

const vagueDescription: Rule = ({ text }) => {
  const words = wordCount(text);
  if (words >= 120) return null;
  return {
    id: "vague-description",
    category: "scam",
    kind: "risk",
    weight: words < 60 ? 0.35 : 0.2,
    title: "Very little detail about the job",
    explanation: `Only ${words} words. Real postings describe the team, responsibilities and requirements; scams and placeholder listings stay vague.`,
    evidence: [],
  };
};

// ───────────────────────── Ghost-job signals ─────────────────────────

const postingAge: Rule = ({ ageDays }) => {
  if (ageDays === null || ageDays < 30) return null;
  const weight = ageDays >= 120 ? 0.7 : ageDays >= 60 ? 0.5 : 0.25;
  return {
    id: "stale-posting",
    category: "ghost",
    kind: "risk",
    weight,
    title: `Open for ${ageDays} days`,
    explanation:
      "Most roles are filled or closed within 30–45 days. Postings that stay up for months are often kept open to collect résumés or signal growth.",
    evidence: [],
  };
};

const evergreenLanguage = patternRule(
  {
    id: "evergreen-language",
    category: "ghost",
    kind: "risk",
    weight: 0.55,
    title: "'Always hiring' / talent-pool language",
    explanation:
      "Phrases like 'talent community' or 'future opportunities' mean there may be no open headcount right now — your application goes into a database.",
  },
  [
    /\b(?:talent (?:pool|community|pipeline|network)|evergreen (?:role|posting|requisition)|future (?:openings|opportunities|roles|positions)|always (?:looking|hiring|accepting)|pipeline (?:role|requisition)|not (?:an )?(?:active|current) (?:opening|position))\b/i,
  ],
);

const noPay: Rule = ({ text }) => {
  const hasPay = /\$\s?\d|\b(?:salary|compensation|pay) (?:range|band)\b|\b\d{2,3}k\b|\b(?:usd|eur|gbp)\s?\d|£\s?\d|€\s?\d/i.test(text);
  if (hasPay) return null;
  return {
    id: "no-pay-range",
    category: "ghost",
    kind: "risk",
    weight: 0.15,
    title: "No pay range listed",
    explanation:
      "Several US states and the EU now require pay ranges. Leaving it out isn't proof of anything, but it correlates with low-intent postings.",
    evidence: [],
  };
};

const historyRules: Rule[] = [
  ({ ctx }) => {
    const h = ctx.history;
    if (!h || h.repostCount < 2) return null;
    return {
      id: "reposted",
      category: "ghost",
      kind: "risk",
      weight: Math.min(0.8, 0.35 + 0.15 * (h.repostCount - 1)),
      title: `Reposted ${h.repostCount} times`,
      explanation:
        "We've seen essentially the same posting go up with different 'posted' dates. Reposting resets the age so the listing looks fresh.",
      evidence: [],
    };
  },
  ({ ctx, ageDays }) => {
    const h = ctx.history;
    const now = ctx.now ?? new Date();
    if (!h) return null;
    const trackedDays = Math.floor((now.getTime() - h.firstSeen.getTime()) / 86_400_000);
    // Only add this when the employer's own date doesn't already tell the story.
    if (trackedDays < 45 || (ageDays !== null && ageDays >= trackedDays)) return null;
    return {
      id: "seen-for-months",
      category: "ghost",
      kind: "risk",
      weight: trackedDays >= 90 ? 0.6 : 0.4,
      title: `First seen ${trackedDays} days ago`,
      explanation: "Someone checked this same posting on Ghost Job Detector over a month ago, and it's still circulating.",
      evidence: [],
    };
  },
  ({ ctx }) => {
    const n = ctx.history?.similarOpenAtCompany ?? 0;
    if (n < 3) return null;
    return {
      id: "duplicate-listings",
      category: "ghost",
      kind: "risk",
      weight: n >= 6 ? 0.45 : 0.3,
      title: `${n} near-identical listings at this company`,
      explanation: "Many copies of one posting (often across cities) can be a résumé-harvesting tactic rather than real headcount.",
      evidence: [],
    };
  },
  ({ ctx }) => {
    if (ctx.history?.stillOpen !== false) return null;
    return {
      id: "closed",
      category: "ghost",
      kind: "trust",
      weight: 0.2,
      title: "Employer has closed this posting",
      explanation: "Our daily check found this listing was taken down on the employer's job board — the role may have been filled.",
      evidence: [],
    };
  },
];

// ───────────────────────── Trust signals ─────────────────────────

const trustedAts: Rule = ({ ctx }) => {
  if (!ctx.sourceUrl) return null;
  const m = ctx.sourceUrl.match(/(greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|smartrecruiters\.com)/i);
  if (!m) return null;
  return {
    id: "official-ats",
    category: "scam",
    kind: "trust",
    weight: 0.5,
    title: "Hosted on the employer's official job board",
    explanation: `This came from ${m[1]}, which companies use to run their own hiring — impersonation is much harder there than on general job boards.`,
    evidence: [],
  };
};

const listsPay: Rule = ({ text }) => {
  const evidence = findAll(text, [/\$\s?\d[\d,]*(?:\.\d+)?\s*(?:k)?\s*(?:-|–|to)\s*\$?\s?\d[\d,]*(?:\.\d+)?\s*k?/i], 1);
  if (!evidence.length) return null;
  return {
    id: "pay-range",
    category: "ghost",
    kind: "trust",
    weight: 0.25,
    title: "Specific pay range listed",
    explanation: "Committing to a pay range usually means a budgeted, real opening.",
    evidence,
  };
};

const describesProcess = patternRule(
  {
    id: "interview-process",
    category: "ghost",
    kind: "trust",
    weight: 0.2,
    title: "Describes the interview process or start date",
  explanation: "Concrete hiring steps or a target start date suggest someone is actively trying to fill the role.",
  },
  [
    /\b(?:interview process|hiring process|our process)\b/i,
    /\b(?:start date|target start|starting (?:in|on) (?:january|february|march|april|may|june|july|august|september|october|november|december))\b/i,
    /\byou(?:'ll| will) report (?:directly )?to\b/i,
  ],
);

export const RULES: Rule[] = [
  upfrontPayment,
  checkOrPaymentApps,
  moneyMule,
  offPlatformInterview,
  sensitiveInfo,
  tooGoodToBeTrue,
  urgency,
  freeEmailContact,
  domainMismatch,
  vagueDescription,
  postingAge,
  evergreenLanguage,
  noPay,
  ...historyRules,
  trustedAts,
  listsPay,
  describesProcess,
];
