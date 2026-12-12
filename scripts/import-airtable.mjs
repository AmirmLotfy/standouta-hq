// Usage: DATABASE_URL=... node scripts/import-airtable.mjs path/to/airtable_prospects_clean.json
// Adds the Airtable "Suprative Prospecting" companies to HQ, after the earlier app's prospects are in.
// A company already in HQ is never added twice: it is matched by website, by website name (aqtar.com = aqtardev.com is NOT
// assumed), by cleaned-up company name, or by the hand-checked list below, and its missing phones, emails and links are
// filled in from Airtable instead.
import fs from "node:fs";
import pg from "pg";

const file = process.argv[2];
const rows = JSON.parse(fs.readFileSync(file, "utf8"));
const MAP = { "Website": "Website design & development", "Rebranding / Branding": "Branding & identity", "SMM": "Social media design", "Digital Marketing": "Media buying", "Marketing strategy": "Marketing strategy", "Business analysis": "Marketing strategy" };
const IND = { "Real Estate": "real-estate", "Restaurants / Cafe": "restaurants-cafes", "Apparel": "retail", "Consumer Goods": "retail", "Furniture": "retail", "Legal": "corporate", "Education": "corporate", "Automotive": "corporate" };
// Checked by hand on Dec 12: same company in Airtable (left) and the earlier app (right), under a different site or name.
const SAME = {
  "alaqtar.com": "aqtardev.com", "satelrealty.com": "satel.sa", "al-tahaluf.com": "hovglobal.com", "riyadh.owis.org": "owis.org",
  "hedaya schools": "alhedaya.edu.sa", "new vision schools": "nv.sch.sa", "almanhal schools": "almanhalschools.edu.sa",
  "leaders development": "leadership.com.sa", "cenomi retail": "cenomiretail.com", "jubairi law": "aljubairi.com", "aip&t": "aiptlaw.com",
  "altwayan": "twayan.com", "هدف للمحاماة": "hadaflaw.com", "olayan": "olayan.com", "qobolak": "qobolak.com", "عطاء التعليمية": "ataa.sa",
  "future vision": "fv.academy",
};
// Wrong website in Airtable: MilkyWay Saudi was saved with Dar Sonbol's site, which is a different company.
const WRONG_SITE = { "MilkyWay Saudi": "darsonbol.com" };
const STOP = /\b(the|al|el|company|co|group|est|establishment|trading|ltd|llc|for|and|of|ksa|saudi|arabia|sa|restaurant|cafe|café|store)\b/g;
const norm = (s) => (s ?? "").toLowerCase().replace(STOP, "").replace(/[^a-z0-9؀-ۿ]/g, "");
const bare = (d) => (d ?? "").toLowerCase().replace(/^(www|sa|store|shop|riyadh)\./, "");

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: /localhost|\/tmp|host=\//.test(process.env.DATABASE_URL ?? "") ? undefined : { rejectUnauthorized: true } });
const existing = (await pool.query("select id, company, domain from hq.prospects")).rows;
const byDomain = new Map(existing.filter((p) => p.domain).map((p) => [bare(p.domain), p.id]));
const byName = new Map(existing.filter((p) => norm(p.company).length > 3).map((p) => [norm(p.company), p.id]));
const seen = new Set();
let added = 0, merged = 0, repeated = 0;
const log = [];

for (const r of rows) {
  if (r.domain === "t.co" || WRONG_SITE[r.company] === r.domain) { r.domain = null; r.website = null; }
  const name = (r.company ?? "").trim();
  const key = r.domain ? bare(r.domain) : norm(name);
  if (seen.has(key) || seen.has(norm(name))) { repeated++; log.push(`repeat in Airtable: ${name}`); continue; }
  seen.add(key); seen.add(norm(name));

  const alias = Object.entries(SAME).find(([k]) => (r.domain && bare(r.domain) === k) || name.toLowerCase().includes(k));
  const matchId = (r.domain && byDomain.get(bare(r.domain))) || (alias && byDomain.get(alias[1])) || byName.get(norm(name));
  if (matchId) {
    await pool.query(
      `update hq.prospects set
         emails = (select array(select distinct unnest(emails || $2::text[]))),
         phones = (select array(select distinct unnest(phones || $3::text[]))),
         socials = (select array(select distinct unnest(socials || $4::text[]))),
         linkedin = coalesce(linkedin, $5), fit_class = coalesce(fit_class, $6), importance = coalesce(importance, $7)
       where id = $1`, [matchId, r.emails ?? [], r.phones ?? [], r.socials ?? [], r.linkedin, r.fit_class, r.importance]);
    merged++; log.push(`merged: ${name}`);
    continue;
  }
  await pool.query(
    `insert into hq.prospects (company, website, domain, industry, city, country, linkedin, socials, emails, phones, fit_class, importance, suggested_services, source, source_id)
     values ($1,$2,$3,$4,$5,'SA',$6,$7,$8,$9,$10,$11,$12,'airtable',$13)`,
    [name, r.domain ? r.website : null, r.domain, IND[r.industry] ?? (r.industry ? r.industry.toLowerCase() : null), r.city, r.linkedin, r.socials ?? [], r.emails ?? [], r.phones ?? [],
     r.fit_class, r.importance, [...new Set((r.suggested_services ?? []).map((s) => MAP[s] ?? s))], r.source_id]);
  added++;
}
if (process.env.VERBOSE) console.log(log.join("\n"));
console.log(JSON.stringify({ added, merged, repeated }));
await pool.end();
