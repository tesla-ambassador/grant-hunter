import { Pool } from "pg";

export interface GrantProgram {
  id: string;
  name: string;
  short_description: string | null;
  deadline: string | null;
  link: string;
  image_url: string | null;
  source: string | null;
  scraped_at: string;
}

// Local default matches the Postgres service in compose.yaml.
const connectionString =
  process.env.DATABASE_URL ?? "postgres://grants:grants@localhost:5433/grants";

// Reuse one pool across hot reloads in dev.
const globalForPg = globalThis as unknown as { pgPool?: Pool };
export const pool = globalForPg.pgPool ?? new Pool({ connectionString });
if (process.env.NODE_ENV !== "production") globalForPg.pgPool = pool;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS programs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    short_description TEXT,
    deadline TEXT,
    link TEXT UNIQUE NOT NULL,
    image_url TEXT,
    scraped_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  ALTER TABLE programs ADD COLUMN IF NOT EXISTS source TEXT;

  -- One row per pasted link; listing pages get one child row per program link.
  CREATE TABLE IF NOT EXISTS scrape_jobs (
    id BIGSERIAL PRIMARY KEY,
    parent_id BIGINT REFERENCES scrape_jobs(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'auto',
    status TEXT NOT NULL DEFAULT 'queued',
    page_kind TEXT,
    framework TEXT,
    rendering TEXT,
    message TEXT,
    program_id TEXT,
    attempts INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS scrape_jobs_queued_idx ON scrape_jobs (id) WHERE status = 'queued';
  CREATE INDEX IF NOT EXISTS scrape_jobs_parent_idx ON scrape_jobs (parent_id);
`;

let schemaReady: Promise<void> | null = null;

/** Creates/updates tables once per process. Safe to run from app and worker at once. */
export function ensureSchema(): Promise<void> {
  schemaReady ??= (async () => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(727274)");
      await client.query(SCHEMA);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      schemaReady = null;
      throw err;
    } finally {
      client.release();
    }
  })();
  return schemaReady;
}

export default pool;
