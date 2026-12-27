import crypto from "crypto";
import pool, { ensureSchema } from "@/lib/db";
import {
  claimJob,
  enqueueJobs,
  finishJob,
  HEARTBEAT_MS,
  requeueStaleJobs,
  touchJob,
  type ScrapeJob,
} from "@/lib/jobs";
import { scrapeUrl } from "@/scrappers/scrape";
import { closeBrowser } from "@/scrappers/render";
import type { ScrapedProgram } from "@/scrappers/types";
import { ScrapeError } from "@/scrappers/utils";

// Jobs processed at the same time.
const CONCURRENCY = Number(process.env.WORKER_CONCURRENCY ?? 3);
const IDLE_MS = 1500;

// Filled in on the very first start so a fresh install has data to show.
const DEFAULT_SOURCES: [string, "auto" | "listing"][] = [
  ["https://www.deutsche-stiftung-engagement-und-ehrenamt.de/foerderung/", "auto"],
  ["https://www.aktion-mensch.de/foerderung/foerderangebote", "auto"],
  ["https://www.bfn.de/suche?k=f%C3%B6rderung", "listing"],
];

let stopping = false;

async function saveProgram(program: ScrapedProgram): Promise<string> {
  const id = crypto.createHash("md5").update(program.link).digest("hex");
  await pool.query(
    `INSERT INTO programs (id, name, short_description, deadline, link, image_url, source)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (link) DO UPDATE SET
       name = excluded.name,
       short_description = excluded.short_description,
       deadline = excluded.deadline,
       image_url = excluded.image_url,
       source = excluded.source,
       scraped_at = now()`,
    [
      id,
      program.name,
      program.short_description,
      program.deadline,
      program.link,
      program.imageUrl,
      program.source,
    ],
  );
  return id;
}

async function processJob(job: ScrapeJob) {
  const heartbeat = setInterval(() => {
    touchJob(job.id).catch((err) => console.error("[WORKER] Heartbeat failed", err));
  }, HEARTBEAT_MS);
  try {
    // Links found on a listing page are scraped as single programs (no recursion).
    const result = await scrapeUrl(job.url, job.mode);
    const site = {
      framework: result.site.framework,
      rendering: result.site.renderedWithBrowser ? ("client" as const) : ("server" as const),
    };

    if (result.kind === "listing") {
      await enqueueJobs(result.links, "single", job.id);
      await finishJob(job.id, {
        status: "done",
        page_kind: "listing",
        message: `Found ${result.links.length} program links`,
        ...site,
      });
      console.log(`[LISTING] ${job.url} → ${result.links.length} links`);
    } else {
      const programId = await saveProgram(result.program);
      await finishJob(job.id, {
        status: "done",
        page_kind: "detail",
        message: result.program.name,
        program_id: programId,
        ...site,
      });
      console.log(`[SAVED] ${result.program.name}`);
    }
  } catch (err) {
    const message =
      err instanceof ScrapeError ? err.message : `Unexpected error: ${(err as Error).message}`;
    if (!(err instanceof ScrapeError)) console.error(err);
    await finishJob(job.id, { status: "failed", message });
    console.log(`[FAILED] ${job.url}: ${message}`);
  } finally {
    clearInterval(heartbeat);
  }
}

async function lane() {
  while (!stopping) {
    const job = await claimJob().catch((err) => {
      console.error("[WORKER] Couldn't claim a job", err);
      return null;
    });
    if (job) await processJob(job);
    else await new Promise((r) => setTimeout(r, IDLE_MS));
  }
}

async function seedIfEmpty() {
  const { rows } = await pool.query<{ jobs: number; programs: number }>(
    `SELECT (SELECT count(*) FROM scrape_jobs)::int AS jobs,
            (SELECT count(*) FROM programs)::int AS programs`,
  );
  if (rows[0].jobs === 0 && rows[0].programs === 0) {
    console.log("[WORKER] Empty database, queueing default sources");
    for (const [url, mode] of DEFAULT_SOURCES) await enqueueJobs([url], mode);
  }
}

async function main() {
  await ensureSchema();
  await requeueStaleJobs();
  await seedIfEmpty();
  console.log(`[WORKER] Waiting for jobs (concurrency ${CONCURRENCY})`);
  const sweep = setInterval(() => {
    requeueStaleJobs().catch((err) => console.error("[WORKER] Couldn't requeue jobs", err));
  }, HEARTBEAT_MS);
  await Promise.all(Array.from({ length: CONCURRENCY }, lane));
  clearInterval(sweep);
  await closeBrowser();
  await pool.end();
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    console.log("[WORKER] Stopping after current jobs…");
    stopping = true;
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
