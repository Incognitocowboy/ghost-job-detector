import { createHash } from "node:crypto";

const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "outlook.com",
  "hotmail.com", "live.com", "msn.com", "aol.com", "icloud.com", "me.com",
  "proton.me", "protonmail.com", "gmx.com", "mail.com", "yandex.com", "zoho.com",
]);

export function isFreeEmailDomain(domain: string): boolean {
  return FREE_EMAIL_DOMAINS.has(domain.toLowerCase());
}

export function extractEmails(text: string): string[] {
  const matches = text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? [];
  return [...new Set(matches.map((m) => m.toLowerCase()))];
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** "Acme Corp, Inc." -> "acme" — used to compare company names with email/URL domains. */
export function companyKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\b(inc|llc|ltd|corp|corporation|co|company|group|holdings|plc|gmbh|the)\b\.?/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/** Lowercase, strip dates/numbers/punctuation so trivial edits and reposts hash the same. */
export function normalizeForFingerprint(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[0-9]+/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function contentHash(text: string): string {
  return createHash("sha256").update(normalizeForFingerprint(text)).digest("hex");
}

function hash64(token: string): bigint {
  // First 8 bytes of SHA-1 is plenty for SimHash feature hashing.
  return createHash("sha1").update(token).digest().readBigUInt64BE(0);
}

/**
 * 64-bit SimHash over word 3-shingles. Near-duplicate postings (a reposted job with a
 * tweaked sentence or new date) land within a few bits of each other, so we can find
 * them with a Hamming-distance query instead of exact matching.
 * Returned as a signed bigint so it fits a Postgres `bigint` column.
 */
export function simhash(text: string): bigint {
  const words = normalizeForFingerprint(text).split(" ").filter(Boolean);
  const counts = new Array<number>(64).fill(0);
  const shingles = words.length < 3 ? [words.join(" ")] : words.slice(0, -2).map((_, i) => words.slice(i, i + 3).join(" "));
  for (const s of shingles) {
    const h = hash64(s);
    for (let bit = 0; bit < 64; bit++) counts[bit] += (h >> BigInt(bit)) & 1n ? 1 : -1;
  }
  let out = 0n;
  for (let bit = 0; bit < 64; bit++) if (counts[bit] > 0) out |= 1n << BigInt(bit);
  return BigInt.asIntN(64, out);
}

export function hammingDistance(a: bigint, b: bigint): number {
  let x = BigInt.asUintN(64, a ^ b);
  let n = 0;
  while (x) {
    x &= x - 1n;
    n++;
  }
  return n;
}

/** Strip ATS HTML (Greenhouse returns entity-escaped HTML) into readable plain text. */
function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&rsquo;|&lsquo;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

export function htmlToText(html: string): string {
  // Greenhouse escapes its HTML once, so text inside it is double-escaped:
  // decode -> strip tags -> decode again.
  const stripped = decodeEntities(html)
    .replace(/<(br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(stripped)
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
