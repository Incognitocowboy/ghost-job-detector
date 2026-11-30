import { htmlToText } from "./analyze/text";

/**
 * Import postings from the public job-board APIs of the three most common
 * applicant-tracking systems. These are official, unauthenticated, read-only APIs
 * that companies publish on purpose — unlike LinkedIn/Indeed, which forbid scraping.
 */

export type AtsSource = "greenhouse" | "lever" | "ashby";

export interface ImportedPosting {
  source: AtsSource;
  /** Canonical URL we re-check daily. */
  sourceUrl: string;
  title: string;
  company: string;
  text: string;
  postedAt: Date | null;
  location: string | null;
}

export type ImportResult =
  | { ok: true; posting: ImportedPosting }
  | { ok: false; reason: "unsupported" | "closed" | "error"; message: string };

interface ParsedUrl {
  source: AtsSource;
  board: string;
  id: string;
}

export function parseAtsUrl(raw: string): ParsedUrl | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);

  if (/(^|\.)greenhouse\.io$/.test(host)) {
    // boards.greenhouse.io/{board}/jobs/{id}  |  job-boards.greenhouse.io/{board}/jobs/{id}
    const i = parts.indexOf("jobs");
    if (i >= 1 && parts[i + 1] && /^\d+$/.test(parts[i + 1])) return { source: "greenhouse", board: parts[i - 1], id: parts[i + 1] };
    // boards.greenhouse.io/embed/job_app?for={board}&token={id}
    const board = url.searchParams.get("for");
    const token = url.searchParams.get("token");
    if (board && token) return { source: "greenhouse", board, id: token };
  }
  if (host === "jobs.lever.co" || host === "jobs.eu.lever.co") {
    if (parts.length >= 2) return { source: "lever", board: parts[0], id: parts[1] };
  }
  if (host === "jobs.ashbyhq.com") {
    if (parts.length >= 2) return { source: "ashby", board: parts[0], id: parts[1] };
  }
  return null;
}

const titleCase = (slug: string) =>
  slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

async function getJson(url: string): Promise<{ status: number; body: unknown }> {
  const res = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "GhostJobDetector/1.0 (portfolio project)" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) return { status: res.status, body: null };
  return { status: res.status, body: await res.json() };
}

async function fromGreenhouse({ board, id }: ParsedUrl): Promise<ImportResult> {
  const { status, body } = await getJson(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs/${encodeURIComponent(id)}`);
  if (status === 404) return { ok: false, reason: "closed", message: "This Greenhouse posting no longer exists — it was closed or removed." };
  const j = body as {
    title: string; company_name?: string; content: string; first_published?: string;
    updated_at?: string; location?: { name?: string };
  } | null;
  if (!j) return { ok: false, reason: "error", message: `Greenhouse returned HTTP ${status}.` };
  const published = j.first_published ?? j.updated_at;
  return {
    ok: true,
    posting: {
      source: "greenhouse",
      sourceUrl: `https://boards.greenhouse.io/${board}/jobs/${id}`,
      title: j.title,
      company: j.company_name || titleCase(board),
      text: htmlToText(j.content),
      postedAt: published ? new Date(published) : null,
      location: j.location?.name ?? null,
    },
  };
}

async function fromLever({ board, id }: ParsedUrl): Promise<ImportResult> {
  const { status, body } = await getJson(`https://api.lever.co/v0/postings/${encodeURIComponent(board)}/${encodeURIComponent(id)}`);
  if (status === 404) return { ok: false, reason: "closed", message: "This Lever posting no longer exists — it was closed or removed." };
  const j = body as {
    text: string; descriptionPlain?: string; additionalPlain?: string; createdAt?: number;
    lists?: { text: string; content: string }[]; categories?: { location?: string };
    salaryRange?: { min: number; max: number; currency: string; interval: string };
  } | null;
  if (!j) return { ok: false, reason: "error", message: `Lever returned HTTP ${status}.` };
  const sections = [
    j.descriptionPlain ?? "",
    ...(j.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`),
    j.salaryRange ? `Compensation: $${j.salaryRange.min.toLocaleString()} - $${j.salaryRange.max.toLocaleString()} ${j.salaryRange.currency} ${j.salaryRange.interval}` : "",
    j.additionalPlain ?? "",
  ];
  return {
    ok: true,
    posting: {
      source: "lever",
      sourceUrl: `https://jobs.lever.co/${board}/${id}`,
      title: j.text,
      company: titleCase(board),
      text: sections.filter(Boolean).join("\n\n").trim(),
      postedAt: j.createdAt ? new Date(j.createdAt) : null,
      location: j.categories?.location ?? null,
    },
  };
}

async function fromAshby({ board, id }: ParsedUrl): Promise<ImportResult> {
  const { status, body } = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}?includeCompensation=true`);
  const j = body as {
    jobs: { id: string; title: string; descriptionPlain?: string; publishedAt?: string; location?: string;
      compensation?: { compensationTierSummary?: string } }[];
  } | null;
  if (!j) return { ok: false, reason: status === 404 ? "closed" : "error", message: `Ashby returned HTTP ${status}.` };
  const job = j.jobs.find((x) => x.id === id);
  if (!job) return { ok: false, reason: "closed", message: "This Ashby posting is no longer on the company's job board." };
  const comp = job.compensation?.compensationTierSummary;
  return {
    ok: true,
    posting: {
      source: "ashby",
      sourceUrl: `https://jobs.ashbyhq.com/${board}/${id}`,
      title: job.title.trim(),
      company: titleCase(board),
      text: [job.descriptionPlain ?? "", comp ? `Compensation: ${comp}` : ""].filter(Boolean).join("\n\n"),
      postedAt: job.publishedAt ? new Date(job.publishedAt) : null,
      location: job.location ?? null,
    },
  };
}

const clip = (s: string, max: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

/** Same limits as pasted input (see CheckRequestSchema), so imported data can't be longer than typed data. */
function capFields(p: ImportedPosting): ImportedPosting {
  return {
    ...p,
    title: clip(p.title, 200),
    company: clip(p.company, 120),
    location: p.location ? clip(p.location, 200) : null,
    text: p.text.slice(0, 30_000),
  };
}

export async function importFromUrl(raw: string): Promise<ImportResult> {
  const parsed = parseAtsUrl(raw);
  if (!parsed) {
    return {
      ok: false,
      reason: "unsupported",
      message: "Links from Greenhouse, Lever and Ashby job boards can be imported. For LinkedIn, Indeed and other sites, paste the job description instead.",
    };
  }
  try {
    const result =
      parsed.source === "greenhouse" ? await fromGreenhouse(parsed) : parsed.source === "lever" ? await fromLever(parsed) : await fromAshby(parsed);
    return result.ok ? { ok: true, posting: capFields(result.posting) } : result;
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    return { ok: false, reason: "error", message: timedOut ? "The job board took too long to respond." : "Couldn't reach the job board." };
  }
}
