import nodemailer from "nodemailer";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

/**
 * Zoho layout today: nouran@standouta.com is a real mailbox and shahd@ / osama@ are aliases inside it.
 * So one app password sends for all three (as their own From address) and one IMAP login reads replies.
 * Amir's amir@standouta.com is an alias in the hello@frameless.com.eg mailbox (optional second login).
 */
type Box = { user: string; pass: string };
const team: Box = { user: process.env.ZOHO_MAILBOX_USER ?? "", pass: process.env.ZOHO_MAILBOX_APP_PASSWORD ?? "" };
const owner: Box | null = process.env.ZOHO_OWNER_MAILBOX_USER
  ? { user: process.env.ZOHO_OWNER_MAILBOX_USER, pass: process.env.ZOHO_OWNER_MAILBOX_APP_PASSWORD ?? "" }
  : null;

export const mailReady = () => Boolean(team.user && team.pass);
const boxFor = (from: string) => (owner && /^amir@/i.test(from) ? owner : team);

export async function sendMail(opts: { from: string; fromName: string; to: string; cc?: string | null; subject: string; text: string; inReplyTo?: string | null; rtl?: boolean }) {
  const box = boxFor(opts.from);
  if (!box.user || !box.pass) throw new Error("Email isn't connected yet. Add the Zoho app password in settings.");
  const t = nodemailer.createTransport({ host: process.env.ZOHO_SMTP_HOST ?? "smtppro.zoho.com", port: 465, secure: true, auth: { user: box.user, pass: box.pass } });
  const html = `<div dir="${opts.rtl ? "rtl" : "ltr"}" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;white-space:pre-wrap">${escapeHtml(opts.text)}</div>`;
  const info = await t.sendMail({
    from: { name: opts.fromName, address: opts.from },
    to: opts.to,
    cc: opts.cc || undefined,
    subject: opts.subject,
    text: opts.text,
    html,
    inReplyTo: opts.inReplyTo || undefined,
    references: opts.inReplyTo || undefined,
  });
  return info.messageId as string;
}

/** System mail (invites, password links). Sent from SYSTEM_FROM, default hello@standouta.com. */
export async function sendSystemMail(opts: { to: string; subject: string; text: string }) {
  const from = process.env.SYSTEM_FROM ?? "hello@standouta.com";
  const box = owner ?? team;
  if (!box.user || !box.pass) throw new Error("Email isn't connected yet, so the invite couldn't be sent.");
  const t = nodemailer.createTransport({ host: process.env.ZOHO_SMTP_HOST ?? "smtppro.zoho.com", port: 465, secure: true, auth: { user: box.user, pass: box.pass } });
  await t.sendMail({ from: { name: "Standouta HQ", address: from }, to: opts.to, subject: opts.subject, text: opts.text });
}

export type Incoming = { messageId: string; inReplyTo?: string; from: string; to: string; subject: string; text: string; date: Date };

/** Read recent inbox mail (last N days). Matching to prospects happens in the scheduler. */
export async function fetchRecent(days = 3): Promise<Incoming[]> {
  const out: Incoming[] = [];
  for (const box of [team, owner].filter((b): b is Box => !!b && !!b.user && !!b.pass)) {
    const client = new ImapFlow({ host: process.env.ZOHO_IMAP_HOST ?? "imappro.zoho.com", port: 993, secure: true, auth: { user: box.user, pass: box.pass }, logger: false });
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

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
