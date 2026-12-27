import type { CheerioAPI } from "cheerio";
import type { ScrapedProgram } from "./types";
import { contentArea } from "./links";
import { cleanText, extractDeadline, toAbsoluteUrl } from "./utils";

type JsonLd = Record<string, unknown>;

/** All JSON-LD objects on the page, with @graph containers flattened. */
function jsonLd($: CheerioAPI): JsonLd[] {
  const items: JsonLd[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).text());
      for (const entry of [data].flat()) {
        if (entry && typeof entry === "object") {
          items.push(entry, ...((entry["@graph"] as JsonLd[]) ?? []));
        }
      }
    } catch {
      // Ignore malformed JSON-LD.
    }
  });
  return items;
}

const str = (v: unknown) => (typeof v === "string" ? cleanText(v) : "");

/** "FuturE - Deutsche Stiftung …" → "FuturE" when the tail is the site name. */
function stripSiteSuffix(title: string, siteName: string) {
  const parts = title.split(/\s+[|–—-]\s+/);
  if (parts.length > 1 && (!siteName || parts.at(-1)!.includes(siteName.slice(0, 12)))) {
    return parts.slice(0, -1).join(" - ");
  }
  return title;
}

function findDeadline($: CheerioAPI, area: ReturnType<typeof contentArea>) {
  // Short elements first, so a label and its date come from the same place.
  let found: string | null = null;
  area.find("p, li, dt, dd, h2, h3, h4, strong, b, span, td").each((_, el) => {
    const text = $(el).text();
    if (text.length < 200) found = extractDeadline(text);
    return !found;
  });
  return found ?? extractDeadline(area.text());
}

/** Pulls grant details out of any program page, regardless of how it's built. */
export function extractProgram(url: string, $: CheerioAPI): ScrapedProgram | null {
  const meta = (key: string) =>
    cleanText($(`meta[property="${key}"], meta[name="${key}"]`).first().attr("content"));
  const ld = jsonLd($).find((item) => str(item.name) || str(item.headline));
  const area = contentArea($);
  const siteName = meta("og:site_name") || meta("application-name");

  const name =
    cleanText(area.find("h1").first().text()) ||
    cleanText($("h1").first().text()) ||
    stripSiteSuffix(meta("og:title"), siteName) ||
    str(ld?.name) ||
    str(ld?.headline) ||
    stripSiteSuffix(cleanText($("title").first().text()), siteName);
  if (!name) return null;

  const firstParagraph = area
    .find("p")
    .toArray()
    .map((p) => cleanText($(p).text()))
    .find((t) => t.length >= 80);

  const description =
    meta("description") ||
    meta("og:description") ||
    str(ld?.description) ||
    firstParagraph ||
    "";

  const ldImage = ld?.image;
  const image =
    meta("og:image") ||
    meta("twitter:image") ||
    (typeof ldImage === "string" ? ldImage : str((ldImage as JsonLd)?.url)) ||
    area.find("img[src]").first().attr("src");

  return {
    name: name.substring(0, 300),
    short_description: description.substring(0, 300) || null,
    deadline: findDeadline($, area),
    imageUrl: toAbsoluteUrl(image, url),
    link: url,
    source: siteName || new URL(url).hostname.replace(/^www\./, ""),
  };
}
