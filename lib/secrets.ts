import crypto from "node:crypto";
import { q, one } from "@/lib/db";

/**
 * Connection secrets (Claude key, Zoho app passwords) saved from the Connections page.
 * Encrypted with AES-256-GCM. The key comes from SECRETS_KEY in the server environment, never from the database,
 * so a copy of the database alone can't read them. Values are never sent back to the browser.
 */
export const SECRET_NAMES = ["ANTHROPIC_API_KEY", "ZOHO_TEAM_APP_PASSWORD", "ZOHO_OWNER_APP_PASSWORD"] as const;
export type SecretName = (typeof SECRET_NAMES)[number];

function key() {
  const k = process.env.SECRETS_KEY;
  if (!k) throw new Error("SECRETS_KEY is missing on the server.");
  return crypto.createHash("sha256").update(k).digest(); // 32 bytes
}

export async function saveSecret(name: SecretName, value: string, by: string) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(value, "utf8"), c.final()]);
  await q(
    `insert into secrets (name, ciphertext, iv, tag, hint, updated_by, updated_at) values ($1,$2,$3,$4,$5,$6,now())
     on conflict (name) do update set ciphertext = excluded.ciphertext, iv = excluded.iv, tag = excluded.tag, hint = excluded.hint, updated_by = excluded.updated_by, updated_at = now()`,
    [name, ct.toString("base64"), iv.toString("base64"), c.getAuthTag().toString("base64"), value.slice(-4), by]);
  cache = null;
}

export async function clearSecret(name: SecretName) {
  await q("delete from secrets where name = $1", [name]);
  cache = null;
}

async function readSecret(name: SecretName): Promise<string | null> {
  const r = await one<{ ciphertext: string; iv: string; tag: string }>("select ciphertext, iv, tag from secrets where name = $1", [name]);
  if (!r) return null;
  try {
    const d = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(r.iv, "base64"));
    d.setAuthTag(Buffer.from(r.tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(r.ciphertext, "base64")), d.final()]).toString("utf8");
  } catch { return null; }
}

export type Mailbox = { user: string; pass: string; smtp: string; imap: string };
export type Config = { anthropicKey: string | null; team: Mailbox | null; owner: Mailbox | null };

let cache: { at: number; value: Config } | null = null;

/** Everything the app needs to reach Claude and Zoho. Saved values win; server environment is the fallback. */
export async function getConfig(): Promise<Config> {
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  const settings = await one<{ value: Record<string, string> }>("select value from settings where key = 'connections'");
  const s = settings?.value ?? {};
  const [anthropic, teamPass, ownerPass] = await Promise.all(SECRET_NAMES.map((n) => readSecret(n).catch(() => null)));
  const box = (user?: string, pass?: string | null, smtp?: string, imap?: string): Mailbox | null =>
    user && pass ? { user, pass, smtp: smtp || "smtppro.zoho.com", imap: imap || "imappro.zoho.com" } : null;
  const value: Config = {
    anthropicKey: anthropic || process.env.ANTHROPIC_API_KEY || null,
    team: box(s.team_user || process.env.ZOHO_MAILBOX_USER, teamPass || process.env.ZOHO_MAILBOX_APP_PASSWORD, s.team_smtp || process.env.ZOHO_SMTP_HOST, s.team_imap || process.env.ZOHO_IMAP_HOST),
    owner: box(s.owner_user || process.env.ZOHO_OWNER_MAILBOX_USER, ownerPass || process.env.ZOHO_OWNER_MAILBOX_APP_PASSWORD, s.owner_smtp || process.env.ZOHO_SMTP_HOST, s.owner_imap || process.env.ZOHO_IMAP_HOST),
  };
  cache = { at: Date.now(), value };
  return value;
}

/** Which secrets are saved, with their last 4 characters only. */
export async function secretStatus() {
  const rows = await q<{ name: SecretName; hint: string; updated_at: Date }>("select name, hint, updated_at from secrets");
  return Object.fromEntries(rows.map((r) => [r.name, { hint: r.hint, at: r.updated_at }])) as Partial<Record<SecretName, { hint: string; at: Date }>>;
}
