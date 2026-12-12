import nodemailer from "nodemailer";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

/**
 * Zoho layout today: nouran@standouta.com is a real mailbox and shahd@ / osama@ are aliases inside it.
 * So one app password sends for all three (as their own From address) and one IMAP login reads replies.
 * Amir's amir@standouta.com is an alias in the hello@frameless.com.eg mailbox (optional second login).
 */
import { getConfig, type Mailbox } from "@/lib/secrets";

/** True once the team mailbox has its app password (saved on the Connections page or in the server environment). */
export const mailReady = async () => !!(await getConfig()).team;
async function boxFor(from: string): Promise<Mailbox | null> {
  const c = await getConfig();
  return c.owner && /^amir@/i.test(from) ? c.owner : c.team;
}
const transport = (b: Mailbox) => nodemailer.createTransport({ host: b.smtp, port: 465, secure: true, auth: { user: b.user, pass: b.pass } });

export async function sendMail(opts: { from: string; fromName: string; to: string; cc?: string | null; subject: string; text: string; inReplyTo?: string | null; rtl?: boolean; cta?: { url: string; label: string } | null; bcc?: string | null }) {
  const box = await boxFor(opts.from);
  if (!box) throw new Error("Email isn't connected yet. Amir needs to add the Zoho app password on the Connections page.");
  const t = transport(box);
  const button = opts.cta
    ? `<p style="margin:22px 0"><a href="${escapeHtml(opts.cta.url)}" style="background:#e5f06a;color:#20211f;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px;display:inline-block">${escapeHtml(opts.cta.label)}</a></p><p style="font-size:12px;color:#777">${escapeHtml(opts.cta.url)}</p>`
    : "";
  const html = `<div dir="${opts.rtl ? "rtl" : "ltr"}" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6"><div style="white-space:pre-wrap">${escapeHtml(opts.text)}</div>${button}</div>`;
  const text = opts.cta ? `${opts.text}\n\n${opts.cta.label}: ${opts.cta.url}` : opts.text;
  const info = await t.sendMail({
    from: { name: opts.fromName, address: opts.from },
    to: opts.to,
    cc: opts.cc || undefined,
    bcc: opts.bcc || undefined,
    subject: opts.subject,
    text,
    html,
    inReplyTo: opts.inReplyTo || undefined,
    references: opts.inReplyTo || undefined,
  });
  return info.messageId as string;
}

/** System mail (invites, password links, client updates). Sent from SYSTEM_FROM, default hello@standouta.com, through the owner mailbox. */
export async function sendSystemMail(opts: { to: string; subject: string; text: string; fromName?: string; replyTo?: string | null; rtl?: boolean; cta?: { url: string; label: string } | null }) {
  const from = process.env.SYSTEM_FROM ?? "hello@standouta.com";
  const c = await getConfig();
  const box = c.owner ?? c.team;
  if (!box) throw new Error("Email isn't connected yet, so the message couldn't be sent. Add a Zoho mailbox on the Connections page first.");
  const button = opts.cta
    ? `<p style="margin:22px 0"><a href="${escapeHtml(opts.cta.url)}" style="background:#e5f06a;color:#20211f;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px;display:inline-block">${escapeHtml(opts.cta.label)}</a></p>`
    : "";
  const html = `<div dir="${opts.rtl ? "rtl" : "ltr"}" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6"><div style="white-space:pre-wrap">${escapeHtml(opts.text)}</div>${button}</div>`;
  await transport(box).sendMail({
    from: { name: opts.fromName ?? "Standouta", address: from },
    replyTo: opts.replyTo || undefined,
    to: opts.to,
    subject: opts.subject,
    text: opts.cta ? `${opts.text}\n\n${opts.cta.label}: ${opts.cta.url}` : opts.text,
    html,
  });
}

export type Incoming = { messageId: string; inReplyTo?: string; from: string; to: string; subject: string; text: string; date: Date };

/** Read recent inbox mail (last N days). Matching to prospects happens in the scheduler. */
export async function fetchRecent(days = 3): Promise<Incoming[]> {
  const out: Incoming[] = [];
  const c = await getConfig();
  for (const box of [c.team, c.owner].filter((b): b is Mailbox => !!b)) {
    const client = new ImapFlow({ host: box.imap, port: 993, secure: true, auth: { user: box.user, pass: box.pass }, logger: false });
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const since = new Date(Date.now() - days * 864e5);
      for await (const msg of client.fetch({ since }, { source: true, envelope: true })) {
        if (!msg.source) continue;
        const p = await simpleParser(msg.source);
        out.push({
          messageId: p.messageId ?? `${box.user}-${msg.uid}`,
          inReplyTo: typeof p.inReplyTo === "string" ? p.inReplyTo : undefined,
          from: (p.from?.value?.[0]?.address ?? "").toLowerCase(),
          to: [p.to].flat().flatMap((a) => (a ? a.value.map((v) => v.address ?? "") : [])).join(", ").toLowerCase(),
          subject: p.subject ?? "",
          text: (p.text ?? "").slice(0, 20000),
          date: p.date ?? new Date(),
        });
      }
    } finally {
      lock.release();
      await client.logout();
    }
  }
  return out;
}

/** Checks that a mailbox can log in to Zoho for sending and for reading replies. Returns a plain-language result. */
export async function testMailbox(b: Mailbox): Promise<string[]> {
  const out: string[] = [];
  try { await transport(b).verify(); out.push("Sending works."); }
  catch (e) { out.push(/535|auth/i.test(String(e)) ? "Sending: Zoho refused the login. Check the address and app password." : `Sending failed: ${String(e).slice(0, 120)}`); }
  const client = new ImapFlow({ host: b.imap, port: 993, secure: true, auth: { user: b.user, pass: b.pass }, logger: false });
  try { await client.connect(); await client.logout(); out.push("Reading replies works."); }
  catch (e) { out.push(/auth|login|imap.*disabled|not enabled|command failed/i.test(String(e)) ? "Reading replies: Zoho refused. Turn on IMAP access for this mailbox, then try again." : `Reading replies failed: ${String(e).slice(0, 120)}`); }
  return out;
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
