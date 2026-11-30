export type SignalCategory = "scam" | "ghost";

/** How a signal pushes the score: risk raises it, trust lowers it. */
export type SignalKind = "risk" | "trust";

export interface Signal {
  id: string;
  category: SignalCategory;
  kind: SignalKind;
  /** 0..1 — how strongly this signal alone indicates the risk. */
  weight: number;
  title: string;
  explanation: string;
  /** Exact snippets from the posting that triggered the signal, for highlighting. */
  evidence: string[];
}

/** Facts we know about this posting beyond its text (from an ATS API or our own history). */
export interface PostingContext {
  title?: string;
  company?: string;
  /** Where the posting came from, e.g. https://boards.greenhouse.io/acme/jobs/123 */
  sourceUrl?: string;
  /** When the employer says it was first published. */
  postedAt?: Date;
  /** "now" — injectable so rules are deterministic in tests. */
  now?: Date;
  history?: PostingHistory;
}

export interface PostingHistory {
  /** First time anyone checked a posting with this fingerprint. */
  firstSeen: Date;
  /** How many distinct times this posting (or a near-duplicate) has been checked. */
  timesSeen: number;
  /** Number of distinct "posted on" dates seen for the same content — i.e. reposts. */
  repostCount: number;
  /** Other open postings from the same company that are near-identical. */
  similarOpenAtCompany: number;
  /** null = unknown, false = the employer closed it. */
  stillOpen: boolean | null;
}

export type Verdict = "low" | "caution" | "high";

export interface Analysis {
  scamScore: number; // 0..100
  ghostScore: number; // 0..100
  verdict: Verdict;
  headline: string;
  signals: Signal[];
  stats: { wordCount: number; ageDays: number | null };
}
