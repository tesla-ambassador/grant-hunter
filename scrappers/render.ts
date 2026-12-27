import type { Browser } from "playwright-core";
import { ScrapeError, USER_AGENT, assertPublicUrl } from "./utils";

let browserPromise: Promise<Browser> | null = null;

/**
 * Starts headless Chromium once and reuses it.
 * Docker sets CHROMIUM_PATH; locally we fall back to an installed Chrome.
 */
function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = (async () => {
      const { chromium } = await import("playwright-core");
      const executablePath = process.env.CHROMIUM_PATH;
      return executablePath
        ? chromium.launch({ executablePath, args: ["--no-sandbox"] })
        : chromium.launch({ channel: "chrome" });
    })();
    browserPromise.catch(() => {
      browserPromise = null;
    });
  }
  return browserPromise;
}

/** Loads a page in headless Chromium and returns the HTML after JavaScript ran. */
export async function renderPage(url: string): Promise<{ url: string; html: string }> {
  await assertPublicUrl(url);

  let browser: Browser;
  try {
    browser = await getBrowser();
  } catch {
    throw new ScrapeError(
      "This page is built in the browser, but no Chromium or Chrome is available to render it.",
    );
  }

  const context = await browser.newContext({ userAgent: USER_AGENT, locale: "de-DE" });
  try {
    const page = await context.newPage();
    // Skip heavy assets; only the DOM matters.
    await page.route("**/*", (route) =>
      ["image", "media", "font"].includes(route.request().resourceType())
        ? route.abort()
        : route.continue(),
    );
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
    } catch {
      // Some sites never go fully idle; use whatever has rendered so far.
    }
    return { url: page.url(), html: await page.content() };
  } finally {
    await context.close();
  }
}

export async function closeBrowser() {
  if (browserPromise) {
    const browser = await browserPromise.catch(() => null);
    browserPromise = null;
    await browser?.close();
  }
}
