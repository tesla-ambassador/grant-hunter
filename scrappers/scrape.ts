import * as cheerio from "cheerio";
import { detectSite } from "./detect";
import { extractProgram } from "./extract";
import { findListingLinks, looksLikeSearchPage } from "./links";
import { renderPage } from "./render";
import type { ScrapeMode, ScrapeResult } from "./types";
import { ScrapeError, fetchPage } from "./utils";

/**
 * Scrapes any link:
 * 1. fetch the HTML and detect how the site is built,
 * 2. render it in headless Chromium if the content is built client-side,
 * 3. decide whether it lists programs or is one program,
 * 4. return the program links or the extracted program.
 */
export async function scrapeUrl(rawUrl: string, mode: ScrapeMode): Promise<ScrapeResult> {
  let page = await fetchPage(rawUrl);
  let $ = cheerio.load(page.html);
  let site = detectSite(page.html, $);

  const render = async () => {
    page = await renderPage(page.url);
    $ = cheerio.load(page.html);
    site = { ...site, renderedWithBrowser: true };
  };

  if (site.rendering === "client") await render();

  // On a homepage every link sits "below" the page, so auto mode can't use
  // that as a listing signal; it only treats a homepage as a listing if asked.
  const isHomepage = () => new URL(page.url).pathname === "/" && !new URL(page.url).search;

  if (mode === "listing" || (mode === "auto" && !isHomepage())) {
    const broad = mode === "listing" || looksLikeSearchPage(new URL(page.url));
    let links = await findListingLinks(page.url, page.html, $, broad);
    if (broad && links.length === 0 && !site.renderedWithBrowser) {
      // Maybe the list is filled in by JavaScript.
      await render().catch(() => {});
      links = await findListingLinks(page.url, page.html, $, broad);
    }
    if (broad || links.length >= 3) {
      if (links.length === 0) {
        throw new ScrapeError("No program links found on this page.");
      }
      return { kind: "listing", site, links };
    }
  }

  let program = extractProgram(page.url, $);
  if (!program && !site.renderedWithBrowser) {
    await render();
    program = extractProgram(page.url, $);
  }
  if (!program) {
    throw new ScrapeError("Couldn't find a program title on this page.");
  }
  return { kind: "detail", site, program };
}
