import { q, one } from "@/lib/db";
import { sendSystemMail } from "@/lib/mail";
import { issueLinkToken, siteUrl } from "@/lib/portal";

type Inviter = { user_id: string; full_name: string; email: string; send_as: string | null };

/** Gives a client contact portal access and emails them a link to set their password (valid 7 days). */
export async function sendPortalInvite(contactId: string, by: Inviter) {
  const c = await one<{ client_id: string; name: string; email: string | null; client_name: string; language: string }>(
    "select cc.client_id, cc.name, cc.email, c.name client_name, c.language from client_contacts cc join clients c on c.id = cc.client_id where cc.id = $1", [contactId]);
  if (!c) throw new Error("That contact no longer exists.");
  if (!c.email) throw new Error("Add an email address for this contact first.");
  const other = await one<{ client_id: string }>("select client_id from portal_users where email = $1", [c.email]);
  if (other && other.client_id !== c.client_id) throw new Error("That email already has portal access for another client.");
  const u = await one<{ id: string }>(`insert into portal_users (client_id, contact_id, email, name, invited_by, invited_at, is_active) values ($1,$2,$3,$4,$5, now(), true)
    on conflict (email) do update set contact_id = excluded.contact_id, name = excluded.name, invited_by = excluded.invited_by, invited_at = now(), is_active = true returning id`,
    [c.client_id, contactId, c.email, c.name, by.user_id]);
  const token = await issueLinkToken(u!.id, "invite");
  const link = `${siteUrl()}/portal/set-password?token=${token}`;
  const ar = c.language === "ar";
  let emailed = true;
  try {
    await sendSystemMail({
      to: c.email, fromName: `${by.full_name} at Standouta`, replyTo: by.send_as ?? by.email, rtl: ar,
      subject: ar ? `دعوة إلى بوابة عملاء ستاندأوتا` : `Your Standouta client portal`,
      text: ar
        ? `مرحبًا ${c.name.split(" ")[0]},\n\nجهّزنا لكم بوابة خاصة لمتابعة مشاريع ${c.client_name}: مراحل العمل، التحديثات، عروض الأسعار والفواتير والعقود، وطلب تعديلات أو اجتماع في أي وقت.\n\nاضغط الرابط أدناه لتعيين كلمة المرور. الرابط صالح لمدة ٧ أيام.\n\n${by.full_name}\nStandouta`
        : `Hi ${c.name.split(" ")[0]},\n\nWe've set up a private portal for ${c.client_name}. You can follow your project's progress and updates, see quotes, invoices and contracts, and send edit requests or ask for a meeting whenever you need.\n\nUse the link below to set your password. It works for 7 days.\n\n${by.full_name}\nStandouta`,
      cta: { url: link, label: ar ? "تعيين كلمة المرور" : "Set your password" },
    });
  } catch { emailed = false; }
  return { client_id: c.client_id, link, emailed };
}

/** One step from an email address: finds or creates the client and the contact, then invites them. */
export async function quickPortalInviteCore(o: { email: string; name: string; client_id?: string | null; client_name?: string | null; country?: string | null; language?: string | null }, by: Inviter) {
  const email = o.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("That email address doesn't look right.");
  const name = o.name.trim().slice(0, 150) || email.split("@")[0];
  let clientId = o.client_id && /^[0-9a-f-]{36}$/.test(o.client_id) ? o.client_id : null;
  if (!clientId) {
    const cname = (o.client_name ?? "").trim().slice(0, 200);
    if (!cname) throw new Error("Pick the client, or type the company name for a new one.");
    const existing = await one<{ id: string }>("select id from clients where lower(name) = lower($1)", [cname]);
    const country = ["SA", "EG", "AE"].includes(o.country ?? "") ? o.country! : "SA";
    clientId = existing?.id ?? (await one<{ id: string }>(`insert into clients (name, country, currency, language, status, account_manager_id, created_by) values ($1,$2,$3,$4,'active',$5,$5) returning id`,
      [cname, country, country === "EG" ? "EGP" : country === "AE" ? "AED" : "SAR", o.language === "ar" ? "ar" : "en", by.user_id]))!.id;
  }
  let contact = await one<{ id: string }>("select id from client_contacts where client_id = $1 and lower(email) = $2", [clientId, email]);
  if (!contact) {
    const first = !(await one("select 1 from client_contacts where client_id = $1", [clientId]));
    contact = await one<{ id: string }>("insert into client_contacts (client_id, name, email, is_primary) values ($1,$2,$3,$4) returning id", [clientId, name, email, first]);
  }
  return sendPortalInvite(contact!.id, by);
}
