import { redirect } from "next/navigation";
import { getMe } from "@/lib/me";
import { one } from "@/lib/db";
import { secretStatus } from "@/lib/secrets";
import { PageHead, Section } from "@/components/ui";
import { ConnectionsForm } from "@/components/connections-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connections · Standouta HQ" };

export default async function Connections() {
  const me = await getMe();
  if (me.role !== "owner") redirect("/");
  const [status, cfg] = await Promise.all([
    secretStatus(),
    one<{ value: Record<string, string> }>("select value from settings where key = 'connections'"),
  ]);
  const v = cfg?.value ?? {};
  return (
    <div className="space-y-5">
      <PageHead title="Connections" sub="The Claude key writes emails. The Zoho mailboxes send them and bring replies back. Only you can see this page, and saved keys are never shown again." />
      <Section title="Set up">
        <ConnectionsForm
          saved={{ claude: status.ANTHROPIC_API_KEY?.hint ?? null, team: status.ZOHO_TEAM_APP_PASSWORD?.hint ?? null, owner: status.ZOHO_OWNER_APP_PASSWORD?.hint ?? null }}
          values={{ team_user: v.team_user ?? "nouran@standouta.com", owner_user: v.owner_user ?? "hello@frameless.com.eg", team_dc: v.team_dc ?? "com", owner_dc: v.owner_dc ?? "com" }}
        />
      </Section>
    </div>
  );
}
