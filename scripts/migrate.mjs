// Runs at build time on Vercel. Applies each db/*.sql file once, in order, then imports the Airtable prospects once.
// Uses MIGRATE_DATABASE_URL (a role that may create tables) when set, else DATABASE_URL. Skips quietly if neither is set.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import pg from "pg";

// Preview builds share the production database, so only production builds change it.
if (process.env.VERCEL_ENV === "preview") { console.log("migrate: preview build, skipping"); process.exit(0); }
const url = process.env.MIGRATE_DATABASE_URL || process.env.DATABASE_URL;
if (!url) { console.log("migrate: no database URL, skipping"); process.exit(0); }
const local = /localhost|host=\//.test(url);
const pool = new pg.Pool({ connectionString: url, ssl: local ? undefined : { rejectUnauthorized: true }, max: 1 });

await pool.query("create schema if not exists hq");
await pool.query("create table if not exists hq._migrations (name text primary key, applied_at timestamptz not null default now())");
const done = new Set((await pool.query("select name from hq._migrations")).rows.map((r) => r.name));

const dir = path.join(process.cwd(), "db");
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  if (done.has(f)) continue;
  const sql = fs.readFileSync(path.join(dir, f), "utf8");
  // 003 and 005 copy from the earlier app's tables; skip them where those tables don't exist.
  if (/from app\./.test(sql)) {
    const has = (await pool.query("select to_regclass('app.prospects') is not null as ok")).rows[0].ok;
    if (!has) { console.log(`migrate: ${f} skipped (no earlier app data)`); await pool.query("insert into hq._migrations (name) values ($1)", [f]); continue; }
  }
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("set local search_path to hq, public");
    await c.query(sql);
    await c.query("insert into hq._migrations (name) values ($1)", [f]);
    await c.query("commit");
    console.log(`migrate: applied ${f}`);
  } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
}

if (!done.has("airtable-import") && fs.existsSync("data/airtable_prospects.json")) {
  execFileSync(process.execPath, ["scripts/import-airtable.mjs", "data/airtable_prospects.json"], { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
  await pool.query("insert into hq._migrations (name) values ('airtable-import') on conflict do nothing");
}
// Let the app's own role use every HQ table, including ones added by new migrations.
if ((await pool.query("select 1 from pg_roles where rolname = 'hq_app'")).rowCount) {
  await pool.query(`grant usage on schema hq to hq_app;
    grant select, insert, update, delete on all tables in schema hq to hq_app;
    grant usage, select on all sequences in schema hq to hq_app`);
}
const n = (await pool.query("select count(*)::int n from hq.prospects")).rows[0].n;
console.log(`migrate: ${n} prospects in HQ`);
await pool.end();
