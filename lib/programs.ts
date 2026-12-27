import { connection } from "next/server";
import pool, { ensureSchema, type GrantProgram } from "@/lib/db";

const COLUMNS = `id, name, short_description, deadline, link, image_url, source,
  to_char(scraped_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS scraped_at`;

// Postgres "undefined_table": the scraper hasn't created the table yet.
function isMissingTable(err: unknown) {
  return (err as { code?: string })?.code === "42P01";
}

export async function getPrograms(): Promise<GrantProgram[]> {
  await connection();
  await ensureSchema();
  try {
    const { rows } = await pool.query<GrantProgram>(
      `SELECT ${COLUMNS} FROM programs ORDER BY scraped_at DESC, name ASC`,
    );
    return rows;
  } catch (err) {
    if (isMissingTable(err)) return [];
    throw err;
  }
}

export async function getProgram(id: string): Promise<GrantProgram | null> {
  await connection();
  await ensureSchema();
  try {
    const { rows } = await pool.query<GrantProgram>(
      `SELECT ${COLUMNS} FROM programs WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  } catch (err) {
    if (isMissingTable(err)) return null;
    throw err;
  }
}
