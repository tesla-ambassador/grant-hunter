import dns from "node:dns/promises";
import net from "node:net";

/** An expected scraping failure; its message is shown to the user as-is. */
export class ScrapeError extends Error {}

export const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

const HEADERS = {
  "user-agent": USER_AGENT,
  "accept-language": "de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7",
  accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
};

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 5;

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateIp(v6.slice(7));
  return (
    v6 === "::" ||
    v6 === "::1" ||
    v6.startsWith("fc") ||
    v6.startsWith("fd") ||
    v6.startsWith("fe80")
  );
}

/**
 * Parses a user-supplied link and refuses anything that isn't a public
 * http(s) address, so pasted links can't reach the database or other
 * internal services.
 */
export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ScrapeError("This isn't a valid link.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ScrapeError("Only http and https links are supported.");
  }
  let addresses: { address: string }[];
  try {
    addresses = await dns.lookup(url.hostname, { all: true });
  } catch {
    throw new ScrapeError(`Couldn't find the site ${url.hostname}.`);
  }
  if (addresses.some((a) => isPrivateIp(a.address))) {
    throw new ScrapeError("Links to private or local addresses aren't allowed.");
  }
  return url;
}

export interface FetchedPage {
  /** Final URL after redirects. */
  url: string;
  html: string;
}

/**
 * Fetches an HTML page. Each redirect hop is checked with assertPublicUrl,
 * network errors are retried, and non-HTML or oversized responses are refused.
 */
export async function fetchPage(rawUrl: string, attempts = 3): Promise<FetchedPage> {
  let url = (await assertPublicUrl(rawUrl)).toString();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetchWithRetry(url, attempts);

    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = (
        await assertPublicUrl(new URL(res.headers.get("location")!, url).toString())
      ).toString();
      continue;
    }
    if (!res.ok) {
      throw new ScrapeError(`The site answered with HTTP ${res.status}.`);
    }
    const type = res.headers.get("content-type") ?? "";
    if (type && !/html|xml/i.test(type)) {
      throw new ScrapeError(`This link is a ${type.split(";")[0]} file, not a web page.`);
    }
    if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) {
      throw new ScrapeError("This page is too large to scrape.");
    }
    const html = await res.text();
    if (html.length > MAX_BYTES) {
      throw new ScrapeError("This page is too large to scrape.");
    }
    return { url, html };
  }
  throw new ScrapeError("Too many redirects.");
}

async function fetchWithRetry(url: string, attempts: number): Promise<Response> {
  for (let i = 1; ; i++) {
    try {
      return await fetch(url, {
        headers: HEADERS,
        redirect: "manual",
        signal: AbortSignal.timeout(20_000),
      });
    } catch (err) {
      if (i >= attempts) {
        const cause = (err as Error & { cause?: { code?: string; message?: string } }).cause;
        const reason =
          cause?.code ?? cause?.message?.split("\n")[0].slice(0, 80) ?? (err as Error).message;
        throw new ScrapeError(`Couldn't reach the site (${reason}).`);
      }
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

/** Collapses runs of whitespace (newlines, indentation) into single spaces. */
export function cleanText(text: string | undefined | null): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

/** Resolves a possibly-relative href against a base URL. */
export function toAbsoluteUrl(href: string | undefined | null, base: string) {
  if (!href) return null;
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

const MONTHS =
  "Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember";
const DATE = String.raw`\d{1,2}\.\s?(?:\d{1,2}\.|(?:${MONTHS}))\s?\d{4}`;

// "Bewerbungsfrist: 31.03.2026", "Nächste Antragsphase: 01.01. – 15.02.2027"
const LABELLED = new RegExp(
  String.raw`(?:Bewerbungsfrist|Antragsfrist|Einreichungsfrist|Einsendeschluss|Bewerbungsschluss|Antragsphase|Bewerbungszeitraum|Frist|Deadline|Application deadline)\s*:\s*([^:]{0,60}?\d{4})`,
  "i",
);
// "... bis zum 10.10.2025"
const UNTIL = new RegExp(String.raw`bis\s+(?:zum\s+)?(${DATE})`, "i");

/** Finds an application deadline or period in page text, or null. */
export function extractDeadline(text: string): string | null {
  const t = cleanText(text);
  const match = t.match(LABELLED) ?? t.match(UNTIL);
  return match ? cleanText(match[1]) : null;
}
