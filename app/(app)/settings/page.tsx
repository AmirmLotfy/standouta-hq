import { getMe } from "@/lib/me";
import { one } from "@/lib/db";
import { PageHead, Section } from "@/components/ui";
import { InstallCard, NotificationSettings } from "@/components/pwa";
import { ProfileForm } from "@/components/profile-form";
import { EmailSettings, ListSettings } from "@/components/outreach-settings";
import { prefsOf } from "@/lib/outreach";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings · Standouta HQ" };
const DEFAULTS = { replies: true, tasks: true, meetings: true, followups: true, wins: true, digest: true, clients: true, chat: true };

export default async function SettingsPage() {
  const me = await getMe();
  const row = await one<{ notify: typeof DEFAULTS | null; devices: number; prefs: unknown; rules: unknown }>(
    `select m.notify, m.prefs, (select count(*)::int from push_subscriptions s where s.user_id = m.user_id) devices,
       (select value from settings where key = 'writer_rules') rules
     from members m where m.user_id = $1`, [me.user_id]);
  const prefs = prefsOf(row?.prefs);
  const r0 = row?.rules;
  const rules = typeof r0 === "string" && r0.trim() ? r0.trim() : null;
  return (
    <div className="space-y-5">
      <PageHead title="Settings" sub="Your profile, how your emails to prospects are written, how the prospects list opens, and what reaches you." />
      <div className="flex flex-wrap gap-2 text-sm">
        {[["#profile", "Profile"], ["#emails", "Emails to prospects"], ["#list", "Prospects list"], ["#app", "App"], ["#notifications", "Notifications"]].map(([h, l]) => (
          <a key={h} href={h} className="chip border border-zinc-700 py-1.5 text-zinc-300 hover:text-mineral">{l}</a>
        ))}
      </div>
      <div id="profile" className="scroll-mt-4"><Section title="Your profile"><ProfileForm me={{ user_id: me.user_id, full_name: me.full_name, color: me.color, title: me.title, phone: me.phone, bio: me.bio, avatar_v: me.avatar_v }} /></Section></div>
      <div id="emails" className="scroll-mt-4"><Section title="Emails to prospects"><EmailSettings prefs={prefs} firstName={me.full_name.split(" ")[0]} title={me.title} teamRules={rules} /></Section></div>
      <div id="list" className="scroll-mt-4"><Section title="Prospects list"><ListSettings prefs={prefs} /></Section></div>
      <div id="app" className="scroll-mt-4"><Section title="Install the app"><InstallCard /></Section></div>
      <div id="notifications" className="scroll-mt-4">
        <Section title="Notifications">
          <NotificationSettings vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null} prefs={{ ...DEFAULTS, ...(row?.notify ?? {}) }} devices={row?.devices ?? 0} />
        </Section>
      </div>
    </div>
  );
}
