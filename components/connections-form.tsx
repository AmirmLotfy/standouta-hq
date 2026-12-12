"use client";
import { useState, useTransition } from "react";
import { Check, KeyRound, Mail, CircleAlert, ExternalLink } from "lucide-react";
import { saveConnections, removeConnection, testConnection } from "@/app/actions";

type Saved = { claude: string | null; team: string | null; owner: string | null };
type Values = { team_user: string; owner_user: string; team_dc: string; owner_dc: string };
const DCS: [string, string][] = [["com", "zoho.com (most accounts)"], ["eu", "zoho.eu"], ["in", "zoho.in"], ["com.au", "zoho.com.au"], ["sa", "zoho.sa"], ["jp", "zoho.jp"], ["ca", "zohocloud.ca"]];

function Result({ r }: { r: { ok: boolean; text: string } | null }) {
  if (!r) return null;
  return <p className={`flex items-start gap-2 text-sm ${r.ok ? "text-citron" : "text-coral"}`}>{r.ok ? <Check size={16} className="mt-0.5 shrink-0" /> : <CircleAlert size={16} className="mt-0.5 shrink-0" />}{r.text}</p>;
}
function SavedBadge({ hint }: { hint: string | null }) {
  return hint ? <span className="chip border border-citron/50 text-citron"><span className="dot" /> Saved, ends in {hint}</span> : <span className="chip border border-zinc-700 text-zinc-400">Not added yet</span>;
}

export function ConnectionsForm({ saved, values }: { saved: Saved; values: Values }) {
  const [p, start] = useTransition();
  const [res, setRes] = useState<Record<string, { ok: boolean; text: string } | null>>({});
  const set = (k: string, r: { ok: boolean; text: string } | null) => setRes((x) => ({ ...x, [k]: r }));
  const test = (k: "claude" | "team" | "owner") => start(async () => { set(k, null); const r = await testConnection(k); set(k, r.ok ? { ok: true, text: r.data } : { ok: false, text: r.error }); });
  const save = (form: HTMLFormElement, k: string) => start(async () => {
    const r = await saveConnections(new FormData(form));
    set(k, r.ok ? { ok: true, text: r.data } : { ok: false, text: r.error });
    if (r.ok) form.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((i) => (i.value = ""));
  });

  return (
    <div className="space-y-8">
      {/* Claude */}
      <form onSubmit={(e) => { e.preventDefault(); save(e.currentTarget, "claude"); }} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-medium"><KeyRound size={17} className="text-citron" /> Claude API key</h3>
          <SavedBadge hint={saved.claude} />
        </div>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-zinc-300">
          <li>Open the <a className="text-blue underline-offset-2 hover:underline" href="https://platform.claude.com/keys/api-keys" target="_blank" rel="noreferrer">API keys page in the Claude Console <ExternalLink size={12} className="inline" /></a> and sign in.</li>
          <li>Click <b className="font-medium text-mineral">Create key</b>, name it &quot;Standouta HQ&quot;, link it to yourself and keep the default workspace.</li>
          <li>Copy the key (it starts with sk-ant-) and paste it here. The Console shows it only once.</li>
        </ol>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input name="anthropic_key" type="password" autoComplete="off" placeholder={saved.claude ? "Paste a new key to replace it" : "sk-ant-..."} className="input" />
          <button className="btn-primary shrink-0" disabled={p}>Save key</button>
          {saved.claude && <button type="button" className="btn-ghost shrink-0" disabled={p} onClick={() => test("claude")}>Test</button>}
          {saved.claude && <button type="button" className="btn-ghost shrink-0" disabled={p} onClick={() => start(async () => { await removeConnection("ANTHROPIC_API_KEY"); set("claude", { ok: true, text: "Removed." }); })}>Remove</button>}
        </div>
        <Result r={res.claude ?? null} />
      </form>

      {/* Mailboxes */}
      {(["team", "owner"] as const).map((who) => (
        <form key={who} onSubmit={(e) => { e.preventDefault(); save(e.currentTarget, who); }} className="space-y-3 border-t border-line pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-medium"><Mail size={17} className="text-citron" /> {who === "team" ? "Team mailbox (Nouran, Shahd and Osama)" : "Your mailbox"}</h3>
            <SavedBadge hint={who === "team" ? saved.team : saved.owner} />
          </div>
          <p className="text-sm text-zinc-400">
            {who === "team"
              ? "Shahd and Osama send from their own addresses, which live inside Nouran's mailbox. So one app password covers all three. Nouran creates it while signed in as nouran@standouta.com."
              : "Used for your own outreach from amir@standouta.com and for invite emails. You create it while signed in to your own Zoho account."}
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-zinc-300">
            <li>Sign in at <a className="text-blue underline-offset-2 hover:underline" href="https://accounts.zoho.com" target="_blank" rel="noreferrer">accounts.zoho.com <ExternalLink size={12} className="inline" /></a> with {who === "team" ? "nouran@standouta.com" : "your Zoho login"}.</li>
            <li>Go to <b className="font-medium text-mineral">Security</b>, then <b className="font-medium text-mineral">App Passwords</b>, then <b className="font-medium text-mineral">Generate New Password</b>. Name it &quot;Standouta HQ&quot;.</li>
            <li>Copy the password and paste it below. Zoho shows it only once.</li>
            <li>In Zoho Mail, open <b className="font-medium text-mineral">Settings</b>, then <b className="font-medium text-mineral">Mail Accounts</b>, pick the address, and tick <b className="font-medium text-mineral">IMAP Access</b>, so HQ can see replies.</li>
          </ol>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <label><span className="label">Mailbox address</span><input name={`${who}_user`} defaultValue={who === "team" ? values.team_user : values.owner_user} className="input" /></label>
            <label><span className="label">App password</span><input name={`${who}_pass`} type="password" autoComplete="off" placeholder={(who === "team" ? saved.team : saved.owner) ? "Saved. Paste to replace" : "From Zoho"} className="input" /></label>
            <label><span className="label">Zoho data center</span>
              <select name={`${who}_dc`} defaultValue={who === "team" ? values.team_dc : values.owner_dc} className="input">{DCS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={p}>Save mailbox</button>
            {(who === "team" ? saved.team : saved.owner) && <button type="button" className="btn-ghost" disabled={p} onClick={() => test(who)}>Test sending and replies</button>}
            {(who === "team" ? saved.team : saved.owner) && <button type="button" className="btn-ghost" disabled={p} onClick={() => start(async () => { await removeConnection(who === "team" ? "ZOHO_TEAM_APP_PASSWORD" : "ZOHO_OWNER_APP_PASSWORD"); set(who, { ok: true, text: "Removed." }); })}>Remove password</button>}
          </div>
          <Result r={res[who] ?? null} />
        </form>
      ))}
    </div>
  );
}
