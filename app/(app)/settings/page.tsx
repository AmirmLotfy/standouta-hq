import { getMe } from "@/lib/me";
import { one } from "@/lib/db";
import { PageHead, Section } from "@/components/ui";
import { InstallCard, NotificationSettings } from "@/components/pwa";
import { ProfileForm } from "@/components/profile-form";

export const metadata = { title: "App & notifications · Standouta HQ" };
const DEFAULTS = { replies: true, tasks: true, meetings: true, followups: true, wins: true, digest: true, clients: true, chat: true };

export default async function SettingsPage() {
  const me = await getMe();
  const row = await one<{ notify: typeof DEFAULTS | null; devices: number }>(
    "select m.notify, (select count(*)::int from push_subscriptions s where s.user_id = m.user_id) devices from members m where m.user_id = $1", [me.user_id]);
  return (
    <div className="space-y-5">
      <PageHead title="App & notifications" sub="Your photo and details, the app on each device you use, and what reaches you." />
      <Section title="Your profile"><ProfileForm me={{ user_id: me.user_id, full_name: me.full_name, color: me.color, title: me.title, phone: me.phone, bio: me.bio, avatar_v: me.avatar_v }} /></Section>
      <Section title="Install the app"><InstallCard /></Section>
      <Section title="Notifications">
        <NotificationSettings vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null} prefs={{ ...DEFAULTS, ...(row?.notify ?? {}) }} devices={row?.devices ?? 0} />
      </Section>
    </div>
  );
}
