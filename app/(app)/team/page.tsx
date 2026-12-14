import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe, isLead } from "@/lib/me";
import { q, one } from "@/lib/db";
import { settings } from "@/lib/data";
import { inviteMember, updateMember, saveSettings } from "@/app/actions";
import { PageHead, Section, Avatar } from "@/components/ui";
import { SyncNow } from "@/components/sync-now";
import { WriterRules } from "@/components/outreach-settings";

export const dynamic = "force-dynamic";

export default async function Team() {
  const me = await getMe();
  if (!isLead(me.role)) redirect("/");
  const [team, cfg] = await Promise.all([q("select user_id, full_name, email, role, title, send_as, signature, color, monthly_contact_target, is_active, onboarded_at, phone, left(md5(avatar), 8) avatar_v from members order by is_active desc, case role when 'owner' then 0 when 'manager' then 1 else 2 end, full_name"), settings()]);
  const owner = me.role === "owner";
  const rulesText = (await one<{ value: unknown }>("select value from settings where key = 'writer_rules'"))?.value;
  const POINTS = ["researched", "email_sent", "follow_up_sent", "call", "reply", "meeting", "proposal", "won", "hero_picked"];
  return (
    <div className="space-y-5">
      <PageHead title="Team" sub="Who's on Standouta HQ, their targets, and how points work." actions={<SyncNow />} />
      <Section title="People">
        <div className="space-y-3">
          {team.map((t) => (
            <details key={t.user_id} className="rounded-xl border border-line p-3">
              <summary className="flex cursor-pointer items-center gap-3"><Avatar name={t.full_name} color={t.color} id={t.user_id} v={t.avatar_v} size={34} /><div className="flex-1"><div className="text-sm font-medium">{t.full_name}{!t.is_active && <span className="ml-2 text-xs text-zinc-500">paused</span>}{t.is_active && !t.onboarded_at && <span className="ml-2 text-xs text-citron">hasn&apos;t finished setup</span>}</div><div className="text-xs capitalize text-zinc-500">{t.role} · {t.send_as ?? t.email}</div></div><span className="text-xs text-zinc-500">{t.monthly_contact_target}/month</span></summary>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <Link href={`/activity?who=${t.user_id}`} className="chip border border-zinc-700 py-1 text-zinc-300">Activity</Link>
                {t.user_id !== me.user_id && <Link href={`/chat?dm=${t.user_id}`} className="chip border border-zinc-700 py-1 text-zinc-300">Message</Link>}
                {t.phone && <a href={`tel:${t.phone}`} className="chip border border-zinc-700 py-1 text-zinc-300">{t.phone}</a>}
              </div>
              <form action={updateMember.bind(null, t.user_id)} className="mt-3 grid gap-2 md:grid-cols-3">
                <div><label className="label">Name</label><input name="full_name" defaultValue={t.full_name} className="input" /></div>
                <div><label className="label">Title</label><input name="title" defaultValue={t.title ?? ""} className="input" placeholder="Business Development" /></div>
                <div><label className="label">Sends from</label><input name="send_as" defaultValue={t.send_as ?? t.email} className="input" /></div>
                {owner && <>
                  <div><label className="label">Role</label><select name="role" defaultValue={t.role} className="input" disabled={t.user_id === me.user_id}><option value="owner">Owner</option><option value="manager">Manager</option><option value="member">Member</option></select></div>
                  <div><label className="label">Monthly contact target</label><input name="monthly_contact_target" type="number" defaultValue={t.monthly_contact_target} className="input" /></div>
                  <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={t.is_active} className="accent-brand" disabled={t.user_id === me.user_id} /> Active</label>
                </>}
                <div className="md:col-span-3"><label className="label">Email signature</label><textarea name="signature" defaultValue={t.signature ?? ""} rows={2} className="input" /></div>
                <button className="btn-soft md:col-span-3">Save</button>
              </form>
            </details>
          ))}
        </div>
      </Section>
      {owner && (
        <Section title="Invite someone">
          <p className="muted mb-3">They get an email with a link to choose their password. The link works for 3 days.</p>
          <form action={inviteMember} className="grid gap-2 md:grid-cols-5">
            <input name="full_name" placeholder="Full name" className="input" required />
            <input name="email" type="email" placeholder="name@standouta.com" className="input" required />
            <input name="title" placeholder="Title" className="input" />
            <select name="role" className="input"><option value="member">Member</option><option value="manager">Manager</option></select>
            <button className="btn-primary">Send invite</button>
          </form>
        </Section>
      )}
      <Section title="Rules for every email">
        <p className="muted mb-3">Claude follows these whenever anyone on the team writes to a prospect, in Arabic or English.</p>
        <WriterRules initial={typeof rulesText === "string" ? rulesText : ""} />
      </Section>
      {owner && (
        <Section title="Targets and points">
          <form action={saveSettings} className="grid gap-3 md:grid-cols-3">
            <div><label className="label">Team contacts per month</label><input name="team_contacts_per_month" type="number" defaultValue={cfg.targets.team_contacts_per_month} className="input" /></div>
            <div><label className="label">Hero picks per month</label><input name="hero_proposals_per_month" type="number" defaultValue={cfg.targets.hero_proposals_per_month} className="input" /></div>
            <div><label className="label">Follow-up days</label><input name="follow_up_days" defaultValue={cfg.followUpDays.join(", ")} className="input" /></div>
            {POINTS.map((k) => <div key={k}><label className="label">{k.replaceAll("_", " ")}</label><input name={`pt_${k}`} type="number" defaultValue={cfg.points[k] ?? 0} className="input" /></div>)}
            <button className="btn-primary md:col-span-3">Save</button>
          </form>
        </Section>
      )}
    </div>
  );
}
