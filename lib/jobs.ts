import pool, { ensureSchema } from "@/lib/db";

export type JobStatus = "queued" | "running" | "done" | "failed";
export type JobMode = "auto" | "single" | "listing";

export interface ScrapeJob {
  id: string;
  parent_id: string | null;
  url: string;
  mode: JobMode;
  status: JobStatus;
  page_kind: "listing" | "detail" | null;
  framework: string | null;
  rendering: "server" | "client" | null;
  message: string | null;
  program_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface JobWithChildren extends ScrapeJob {
  children: ScrapeJob[];
}

const COLUMNS = `id::text, parent_id::text, url, mode, status, page_kind, framework,
  rendering, message, program_id,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at,
  to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS updated_at`;

export async function enqueueJobs(urls: string[], mode: JobMode, parentId?: string) {
  if (!urls.length) return;
  await ensureSchema();
  await pool.query(
    `INSERT INTO scrape_jobs (url, mode, parent_id)
     SELECT unnest($1::text[]), $2, $3::bigint`,
    [urls, mode, parentId ?? null],
  );
}

/** Latest pasted links, each with the program links found under it. */
export async function listJobs(limit = 30): Promise<JobWithChildren[]> {
  await ensureSchema();
  const { rows: parents } = await pool.query<ScrapeJob>(
    `SELECT ${COLUMNS} FROM scrape_jobs WHERE parent_id IS NULL
     ORDER BY scrape_jobs.id DESC LIMIT $1`,
    [limit],
  );
  if (!parents.length) return [];
  const { rows: children } = await pool.query<ScrapeJob>(
    `SELECT ${COLUMNS} FROM scrape_jobs WHERE parent_id = ANY($1::bigint[]) ORDER BY scrape_jobs.id`,
    [parents.map((p) => p.id)],
  );
  return parents.map((p) => ({
    ...p,
    children: children.filter((c) => c.parent_id === p.id),
  }));
}

export async function retryJob(id: string) {
  await pool.query(
    `UPDATE scrape_jobs SET status = 'queued', message = NULL, updated_at = now()
     WHERE id = $1 AND status = 'failed'`,
    [id],
  );
}

/** Removes pasted links whose work is completely finished. */
export async function clearFinishedJobs() {
  await pool.query(
    `DELETE FROM scrape_jobs p
     WHERE p.parent_id IS NULL
       AND p.status IN ('done', 'failed')
       AND NOT EXISTS (
         SELECT 1 FROM scrape_jobs c
         WHERE c.parent_id = p.id AND c.status IN ('queued', 'running')
       )`,
  );
}

// ---- Worker side ----

/** Atomically takes the oldest queued job, so several workers never share one. */
export async function claimJob(): Promise<ScrapeJob | null> {
  const { rows } = await pool.query<ScrapeJob>(
    `UPDATE scrape_jobs
     SET status = 'running', attempts = attempts + 1, updated_at = now()
     WHERE id = (
       SELECT id FROM scrape_jobs WHERE status = 'queued'
       ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED
     )
     RETURNING ${COLUMNS}`,
  );
  return rows[0] ?? null;
}

export async function finishJob(
  id: string,
  update: {
    status: "done" | "failed";
    message: string;
    page_kind?: "listing" | "detail";
    framework?: string;
    rendering?: "server" | "client";
    program_id?: string;
  },
) {
  await pool.query(
    `UPDATE scrape_jobs SET status = $2, message = $3, page_kind = $4,
       framework = $5, rendering = $6, program_id = $7, updated_at = now()
     WHERE id = $1`,
    [
      id,
      update.status,
      update.message,
      update.page_kind ?? null,
      update.framework ?? null,
      update.rendering ?? null,
      update.program_id ?? null,
    ],
  );
}

// How often a worker marks its running job as alive, and how long a job can go
// without that before it counts as abandoned.
export const HEARTBEAT_MS = 30_000;
const STALE_MS = 4 * HEARTBEAT_MS;

/** Marks a running job as still being worked on. */
export async function touchJob(id: string) {
  await pool.query(
    `UPDATE scrape_jobs SET updated_at = now() WHERE id = $1 AND status = 'running'`,
    [id],
  );
}

/**
 * Jobs left "running" by a worker that stopped mid-way go back in the queue.
 * Jobs another live worker is still processing are left alone.
 */
export async function requeueStaleJobs() {
  await pool.query(
    `UPDATE scrape_jobs SET status = 'queued', updated_at = now()
     WHERE status = 'running' AND updated_at < now() - $1 * interval '1 millisecond'`,
    [STALE_MS],
  );
}
