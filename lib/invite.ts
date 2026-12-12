import { auth } from "@/lib/auth";
import { q, one } from "@/lib/db";

const PALETTE = ["#f08472", "#99c3e8", "#e5f06a", "#c6c8c0"];

/** Adds someone to HQ (or reactivates them) and emails them a link to choose a password. */
export async function inviteSomeone(o: { email: string; name: string; role: "owner" | "manager" | "member"; title?: string | null }) {
  const email = o.email.trim().toLowerCase();
  let user = await one<{ id: string }>(`select id from "user" where email = $1`, [email]);
  if (!user) {
    const pw = crypto.randomUUID() + crypto.randomUUID(); // never shown; replaced by the person's own password
    const res = await auth.api.createUser({ body: { email, name: o.name, password: pw } });
    user = { id: res.user.id };
  }
  const count = await one<{ n: number }>("select count(*)::int as n from members");
  await q(`insert into members (user_id, full_name, email, role, title, send_as, color) values ($1,$2,$3,$4,$5,$3,$6)
           on conflict (user_id) do update set full_name = excluded.full_name, role = excluded.role, title = coalesce(excluded.title, members.title), is_active = true`,
    [user.id, o.name, email, o.role, o.title ?? null, PALETTE[(count?.n ?? 0) % PALETTE.length]]);
  await auth.api.requestPasswordReset({ body: { email, redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/set-password` } });
  return user.id;
}

/** Sends invites Amir asked for that were queued in a migration. Each row is claimed once, so nobody gets two emails. */
export async function sendQueuedInvites() {
  const rows = await q<{ id: string; email: string; full_name: string; role: "manager" | "member"; title: string | null; kind: string; client_name: string | null; country: string | null; language: string | null }>(
    `update pending_invites set status = 'sending', tried_at = now() where id in (select id from pending_invites where status = 'pending' for update skip locked) returning id, email, full_name, role, title, kind, client_name, country, language`);
  const owner = await one<{ user_id: string; full_name: string; email: string; send_as: string | null }>("select user_id, full_name, email, send_as from members where role = 'owner' and is_active order by created_at limit 1");
  const out: { email: string; result: string }[] = [];
  for (const r of rows) {
    try {
      if (r.kind === "portal") {
        if (!owner) throw new Error("No owner to send the invite from.");
        const { quickPortalInviteCore } = await import("@/lib/portal-invite");
        const x = await quickPortalInviteCore({ email: r.email, name: r.full_name, client_name: r.client_name, country: r.country, language: r.language }, owner);
        if (!x.emailed) throw new Error("The portal invite email didn't go out.");
      } else await inviteSomeone({ email: r.email, name: r.full_name, role: r.role, title: r.title });
      await q("update pending_invites set status = 'sent', sent_at = now(), error = null where id = $1", [r.id]);
      out.push({ email: r.email, result: "sent" });
    } catch (e) {
      const msg = String(e instanceof Error ? e.message : e).slice(0, 300);
      await q("update pending_invites set status = 'failed', error = $2 where id = $1", [r.id, msg]);
      out.push({ email: r.email, result: `failed: ${msg}` });
    }
  }
  return out;
}
