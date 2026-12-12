import webpush from "web-push";
import { q } from "@/lib/db";

export type NotifyKind = "replies" | "tasks" | "meetings" | "followups" | "wins" | "digest" | "clients" | "chat";
export type PushMessage = { title: string; body: string; url?: string; tag?: string };

let configured: boolean | null = null;
export function pushReady() {
  if (configured !== null) return configured;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  configured = !!(pub && priv);
  if (configured) webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:hello@standouta.com", pub!, priv!);
  return configured;
}

/** Sends to every device of each person who has that kind of notification on. Never throws. */
export async function notify(userIds: (string | null | undefined)[], kind: NotifyKind, msg: PushMessage) {
  const ids = [...new Set(userIds.filter(Boolean) as string[])];
  if (!ids.length || !pushReady()) return 0;
  let sent = 0;
  try {
    const subs = await q<{ id: string; endpoint: string; p256dh: string; auth: string }>(
      `select s.id, s.endpoint, s.p256dh, s.auth from push_subscriptions s join members m on m.user_id = s.user_id
       where s.user_id = any($1) and m.is_active and coalesce((m.notify->>$2)::boolean, true)`, [ids, kind]);
    const payload = JSON.stringify({ ...msg, url: msg.url ?? "/" });
    await Promise.all(subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 12, urgency: kind === "replies" || kind === "meetings" ? "high" : "normal" });
        await q("update push_subscriptions set last_ok_at = now() where id = $1", [s.id]);
        sent++;
      } catch (e: unknown) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await q("delete from push_subscriptions where id = $1", [s.id]); // device unsubscribed
      }
    }));
  } catch { /* notifications never break the action that triggered them */ }
  return sent;
}
