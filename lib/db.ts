import { Pool, types, type QueryResultRow } from "pg";

// Plain DATE columns come back as "YYYY-MM-DD" strings, so a date never shifts with the server's time zone.
types.setTypeParser(1082, (v: string) => v);

// One pool per server instance. Uses the direct (unpooled) Neon URL so search_path can be set as a startup option.
const g = globalThis as unknown as { __hqPool?: Pool };
export const pool =
  g.__hqPool ??
  (g.__hqPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    options: "-c search_path=hq,public", // set at connect time, before any query runs
    ssl: /localhost|host=\//.test(process.env.DATABASE_URL ?? "") ? undefined : { rejectUnauthorized: true },
  }));

export async function q<T extends QueryResultRow = Record<string, any>>(text: string, params: unknown[] = []): Promise<T[]> {
  const r = await pool.query<T>(text, params);
  return r.rows;
}
export async function one<T extends QueryResultRow = Record<string, any>>(text: string, params: unknown[] = []): Promise<T | null> {
  const r = await pool.query<T>(text, params);
  return r.rows[0] ?? null;
}
