import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { one, q } from "@/lib/db";

/**
 * Client portal sign-in. Kept fully apart from staff accounts: clients live in portal_users,
 * their sessions in portal_sessions, and nothing here can reach a staff page.
 */
export const PORTAL_COOKIE = "hq_portal";
const SESSION_DAYS = 30;

export type PortalUser = { id: string; client_id: string; name: string; email: string; client_name: string; language: "en" | "ar"; country: string; tz: string };

const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const newToken = () => crypto.randomBytes(32).toString("base64url");

export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}
export function checkPassword(pw: string, stored: string | null) {
  if (!stored?.startsWith("scrypt$")) return false;
  const [, s, k] = stored.split("$");
  const key = crypto.scryptSync(pw, Buffer.from(s, "base64"), 64, { N: 16384, r: 8, p: 1 });
  const want = Buffer.from(k, "base64");
  return key.length === want.length && crypto.timingSafeEqual(key, want);
}

export async function startSession(userId: string) {
  const token = newToken();
  await q("insert into portal_sessions (token_hash, portal_user_id, expires_at) values ($1,$2, now() + interval '30 days')", [sha(token), userId]);
  await q("update portal_users set last_login_at = now(), failed_logins = 0, locked_until = null where id = $1", [userId]);
  (await cookies()).set(PORTAL_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86400 });
}
export async function endSession() {
  const c = await cookies();
  const t = c.get(PORTAL_COOKIE)?.value;
  if (t) await q("delete from portal_sessions where token_hash = $1", [sha(t)]);
  c.delete(PORTAL_COOKIE);
}

export async function portalUser(): Promise<PortalUser | null> {
  const t = (await cookies()).get(PORTAL_COOKIE)?.value;
  if (!t) return null;
  return one<PortalUser>(
    `select u.id, u.client_id, u.name, u.email, c.name client_name, c.language, c.country,
            case c.country when 'EG' then 'Africa/Cairo' when 'AE' then 'Asia/Dubai' when 'QA' then 'Asia/Qatar' when 'KW' then 'Asia/Kuwait' when 'BH' then 'Asia/Bahrain' when 'OM' then 'Asia/Muscat' when 'JO' then 'Asia/Amman' else 'Asia/Riyadh' end tz
       from portal_sessions s join portal_users u on u.id = s.portal_user_id join clients c on c.id = u.client_id
      where s.token_hash = $1 and s.expires_at > now() and u.is_active and c.status <> 'past'`, [sha(t)]);
}
export async function requirePortal() {
  const u = await portalUser();
  if (!u) redirect("/portal/login");
  return u;
}

/** One-time link for setting a password (invite or reset). Valid 7 days for invites, 2 hours for resets. */
export async function issueLinkToken(userId: string, purpose: "invite" | "reset") {
  const token = newToken();
  await q("delete from portal_tokens where portal_user_id = $1 and purpose = $2 and used_at is null", [userId, purpose]);
  await q(`insert into portal_tokens (token_hash, portal_user_id, purpose, expires_at) values ($1,$2,$3, now() + ($4 || ' hours')::interval)`,
    [sha(token), userId, purpose, purpose === "invite" ? "168" : "2"]);
  return token;
}
export async function readLinkToken(token: string) {
  return one<{ portal_user_id: string; purpose: string; email: string; name: string }>(
    `select t.portal_user_id, t.purpose, u.email, u.name from portal_tokens t join portal_users u on u.id = t.portal_user_id
      where t.token_hash = $1 and t.used_at is null and t.expires_at > now() and u.is_active`, [sha(token)]);
}
export async function useLinkToken(token: string) {
  return one<{ portal_user_id: string }>("update portal_tokens set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() returning portal_user_id", [sha(token)]);
}

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || null;
}

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "https://hq.standouta.com").replace(/\/$/, "");
