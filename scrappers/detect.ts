import type { CheerioAPI } from "cheerio";
import type { SiteProfile } from "./types";

// Ordered: JavaScript frameworks first (they decide how content is
// delivered), then CMSs. First match wins.
const FRAMEWORKS: { name: string; test: (html: string, generator: string) => boolean }[] = [
  { name: "Next.js", test: (h) => /id="__NEXT_DATA__"|self\.__next_f|\/_next\/static\//.test(h) },
  { name: "Nuxt", test: (h) => /__NUXT__|__NUXT_DATA__|\/_nuxt\//.test(h) },
  { name: "Gatsby", test: (h) => /id="___gatsby"/.test(h) },
  { name: "SvelteKit", test: (h) => /__sveltekit|data-sveltekit/.test(h) },
  { name: "Remix", test: (h) => /__remixContext/.test(h) },
  { name: "Astro", test: (h) => /<astro-island|astro-[a-z0-9]{6,}/.test(h) },
  { name: "Angular", test: (h) => /ng-version=|<app-root/.test(h) },
  { name: "WordPress", test: (h, g) => /wordpress/i.test(g) || /\/wp-content\//.test(h) },
  { name: "Drupal", test: (h, g) => /drupal/i.test(g) || /data-drupal-|\/sites\/default\/files\//.test(h) },
  { name: "TYPO3", test: (h, g) => /typo3/i.test(g) || /typo3temp|typo3conf/.test(h) },
  { name: "Joomla", test: (h, g) => /joomla/i.test(g) },
  { name: "Wix", test: (h, g) => /wix\.com/i.test(g) || /static\.parastorage\.com/.test(h) },
  { name: "Webflow", test: (h) => /data-wf-site/.test(h) },
  { name: "React", test: (h) => /<div id="root">\s*<\/div>|data-reactroot/.test(h) },
  { name: "Vue", test: (h) => /<div id="app">\s*<\/div>|data-v-app/.test(h) },
];

/** Visible text length of the page body, ignoring scripts and styles. */
export function visibleTextLength($: CheerioAPI): number {
  const body = $("body").clone();
  body.find("script, style, noscript, template, svg").remove();
  return body.text().replace(/\s+/g, " ").trim().length;
}

/** Works out which framework/CMS built a page and whether it's client-rendered. */
export function detectSite(html: string, $: CheerioAPI): SiteProfile {
  const generator = $('meta[name="generator"]').attr("content") ?? "";
  const framework =
    FRAMEWORKS.find((f) => f.test(html, generator))?.name ?? "Static HTML";

  // A page whose HTML has almost no text but ships scripts is an app shell:
  // the content only appears after JavaScript runs.
  const rendering =
    visibleTextLength($) < 300 && $("script[src]").length > 0
      ? "client"
      : "server";

  return { framework, rendering, renderedWithBrowser: false };
}
