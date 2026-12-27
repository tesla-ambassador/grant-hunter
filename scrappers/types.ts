export interface ScrapedProgram {
  name: string;
  short_description: string | null;
  link: string;
  deadline: string | null;
  imageUrl: string | null;
  /** Site name (og:site_name) or hostname. */
  source: string;
}

/** How a site is built, as far as the HTML tells us. */
export interface SiteProfile {
  /** e.g. "Next.js", "WordPress", "Static HTML". */
  framework: string;
  /**
   * "server": the HTML already has the content.
   * "client": content is built by JavaScript, so it needs a real browser.
   */
  rendering: "server" | "client";
  /** True once the page was rendered with headless Chromium. */
  renderedWithBrowser: boolean;
}

/**
 * auto:    decide per page whether it's one program or a listing
 * single:  treat the link as one program page
 * listing: treat the link as a page that links to many programs
 */
export type ScrapeMode = "auto" | "single" | "listing";

export type ScrapeResult =
  | { kind: "listing"; site: SiteProfile; links: string[] }
  | { kind: "detail"; site: SiteProfile; program: ScrapedProgram };
