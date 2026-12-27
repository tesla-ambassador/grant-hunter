import * as cheerio from "cheerio";
import type { CheerioAPI } from "cheerio";
import { cleanText, fetchPage, toAbsoluteUrl } from "./utils";

const MAX_LINKS = 60;
const MAX_PAGES = 3;
const FILE_EXT = /\.(pdf|jpe?g|png|gif|svg|webp|zip|docx?|xlsx?|pptx?|mp4|mp3|ics|xml|json)$/i;
const CHROME = "header, nav, footer, aside, [role=navigation], [role=banner], [role=contentinfo], .breadcrumb, .breadcrumbs, .pagination, .pager";

const bareHost = (host: string) => host.replace(/^www\./, "");
const withSlash = (path: string) => (path.endsWith("/") ? path : `${path}/`);

/** Normalises a link: same site only, no fragments, no files. */
function normalise(href: string | undefined, page: URL): URL | null {
  const abs = toAbsoluteUrl(href, page.toString());
  if (!abs) return null;
  const url = new URL(abs);
  url.hash = "";
  if (!/^https?:$/.test(url.protocol)) return null;
  if (bareHost(url.hostname) !== bareHost(page.hostname)) return null;
  if (FILE_EXT.test(url.pathname)) return null;
  if (url.pathname === page.pathname && url.search === page.search) return null;
  return url;
}

/** Is `url` a page below `page` in the site's path tree? */
function isChild(url: URL, page: URL) {
  const base = withSlash(page.pathname);
  return url.pathname.startsWith(base) && url.pathname.length > base.length && !url.search;
}

/** The page's main content area, without navigation, header and footer. */
export function contentArea($: CheerioAPI) {
  const main = $("main, [role=main], #main, #content, .main-content").first();
  const area = (main.length ? main : $("body")).clone();
  area.find(CHROME).remove();
  return area;
}

/**
 * Links under the page's own path, both from <a> tags and from data that
 * JavaScript frameworks embed in the HTML (Next.js / Nuxt payloads), where
 * listing pages often keep their items instead of in plain links.
 */
function childLinks(page: URL, html: string, $: CheerioAPI): URL[] {
  const found = new Map<string, URL>();
  const add = (u: URL | null) => {
    if (u && isChild(u, page)) found.set(u.toString().replace(/\/$/, ""), u);
  };

  $("a[href]").each((_, el) => add(normalise($(el).attr("href"), page)));

  const escapedPath = withSlash(page.pathname).replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const embedded = new RegExp(`(?:https?:\\\\?/\\\\?/[^"'\\s\\\\]+)?(${escapedPath}[A-Za-z0-9._~%-]+(?:/[A-Za-z0-9._~%-]+)*)`, "g");
  for (const [, path] of html.matchAll(embedded)) {
    add(normalise(path, page));
  }
  return [...found.values()];
}

/**
 * Content links that look like result titles (for search/result pages
 * whose items don't live under the page's path).
 */
function contentLinks(page: URL, $: CheerioAPI): URL[] {
  const found = new Map<string, URL>();
  contentArea($)
    .find("a[href]")
    .each((_, el) => {
      const a = $(el);
      const text = cleanText(a.text());
      const isTitle = a.closest("h2, h3, h4").length > 0 || a.find("h2, h3, h4").length > 0;
      if (text.length < 12 && !isTitle) return;
      const url = normalise(a.attr("href"), page);
      // Same path with other query params = filters, sorting or paging.
      if (!url || url.pathname === page.pathname) return;
      found.set(url.toString(), url);
    });
  return [...found.values()];
}

/** The page's "next page" link, if it has one. */
function nextPageUrl(page: URL, $: CheerioAPI): string | null {
  const href = [
    'link[rel="next"]',
    'a[rel="next"]',
    ".pager__item--next a",
    ".pagination-next a",
    'a[aria-label*="next" i]',
    'a[aria-label*="nächste" i]',
  ]
    .map((sel) => $(sel).first().attr("href"))
    .find(Boolean);
  return href ? toAbsoluteUrl(href, page.toString()) : null;
}

/** Search and result pages are listings even though nothing sits under their path. */
export function looksLikeSearchPage(url: URL) {
  return (
    /such|search|ergebnis|result|treffer/i.test(url.pathname) ||
    /[?&](q|k|s|query|search|suche|keys)=/i.test(url.search)
  );
}

/**
 * Finds program links on a listing page.
 * With `broad`, falls back to title-like content links and follows
 * pagination; otherwise only links below the page's own path count.
 */
export async function findListingLinks(
  pageUrl: string,
  html: string,
  $: CheerioAPI,
  broad: boolean,
): Promise<string[]> {
  let page = new URL(pageUrl);
  let links = childLinks(page, html, $);
  if (!broad || links.length >= 3) {
    return links.slice(0, MAX_LINKS).map(String);
  }

  const all = new Map<string, URL>();
  let current$ = $;
  for (let n = 1; n <= MAX_PAGES; n++) {
    links = contentLinks(page, current$);
    links.forEach((u) => all.set(u.toString(), u));

    const next = nextPageUrl(page, current$);
    if (!next || all.size >= MAX_LINKS) break;
    try {
      const fetched = await fetchPage(next);
      page = new URL(fetched.url);
      current$ = cheerio.load(fetched.html);
    } catch {
      break;
    }
  }
  return [...all.keys()].slice(0, MAX_LINKS);
}
