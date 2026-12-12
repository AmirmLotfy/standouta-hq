"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Plus, Check, Loader2, Mail, Phone, KeyRound, UserX, UserCheck, Trash2, Send, ListChecks, CalendarCheck, CalendarX, Eye, EyeOff, Link2, Copy, Star, PenLine,
} from "lucide-react";
import {
  saveClient, saveContact, removeContact, invitePortal, quickPortalInvite, setPortalAccess, saveProject, addMilestones, toggleMilestone, editMilestone, postUpdate,
  setRequestStatus, replyToRequest, requestToTask, confirmMeeting, declineMeeting, type ClientIn,
} from "@/app/biz-actions";
import { Dialog } from "@/components/doc-editor";
import { Avatar } from "@/components/ui";
import { CURRENCIES } from "@/lib/docs";
import { SERVICES } from "@/lib/types";

type Member = { id: string; name: string; color: string };
const useRun = () => {
  const r = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [p, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => start(async () => { const res = await fn(); if (!res.ok) return setErr((res as { error: string }).error); setErr(null); after?.(); r.refresh(); });
  return { err, p, run, setErr };
};
const Err = ({ e }: { e: string | null }) => (e ? <p className="mt-2 text-sm text-coral" role="alert">{e}</p> : null);
const Field = ({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) => <label className={`block ${className}`}><span className="label mb-1.5 block">{label}</span>{children}</label>;

// ---------- Client details ----------
export function ClientForm({ initial, team, lead, onDone, prospects }: { initial: ClientIn; team: Member[]; lead: boolean; onDone?: (id: string) => void; prospects?: { id: string; company: string }[] }) {
  const [v, setV] = useState<ClientIn>(initial);
  const { err, p, run } = useRun();
  const set = (patch: Partial<ClientIn>) => setV({ ...v, ...patch });
  return (
    <div className="space-y-3">
      {prospects && !v.id && (
        <Field label="Start from a prospect (optional)">
          <select value={v.prospect_id ?? ""} onChange={(e) => { const pr = prospects.find((x) => x.id === e.target.value); set({ prospect_id: e.target.value || null, name: pr ? pr.company : v.name }); }} className="input">
            <option value="">No, a new company</option>{prospects.map((x) => <option key={x.id} value={x.id}>{x.company}</option>)}
          </select>
        </Field>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input value={v.name} onChange={(e) => set({ name: e.target.value })} dir="auto" className="input" required /></Field>
        <Field label="Legal name (on contracts and invoices)"><input value={v.legal_name ?? ""} onChange={(e) => set({ legal_name: e.target.value })} dir="auto" className="input" /></Field>
        <Field label="Country">
          <select value={v.country ?? "SA"} onChange={(e) => set({ country: e.target.value, currency: ({ SA: "SAR", EG: "EGP", AE: "AED" } as Record<string, string>)[e.target.value] ?? "USD" })} className="input">
            {[["SA", "Saudi Arabia"], ["EG", "Egypt"], ["AE", "UAE"], ["KW", "Kuwait"], ["QA", "Qatar"], ["BH", "Bahrain"], ["OM", "Oman"], ["JO", "Jordan"], ["US", "Other"]].map(([c, l]) => <option key={c} value={c}>{l}</option>)}
          </select>
        </Field>
        <Field label="City"><input value={v.city ?? ""} onChange={(e) => set({ city: e.target.value })} className="input" /></Field>
        <Field label="Address" className="sm:col-span-2"><input value={v.address ?? ""} onChange={(e) => set({ address: e.target.value })} dir="auto" className="input" /></Field>
        <Field label="VAT number"><input value={v.vat_number ?? ""} onChange={(e) => set({ vat_number: e.target.value })} className="input" /></Field>
        <Field label="Commercial registration"><input value={v.cr_number ?? ""} onChange={(e) => set({ cr_number: e.target.value })} className="input" /></Field>
        <Field label="Website"><input value={v.website ?? ""} onChange={(e) => set({ website: e.target.value })} className="input" placeholder="https://" /></Field>
        <Field label="Industry"><input value={v.industry ?? ""} onChange={(e) => set({ industry: e.target.value })} className="input" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Currency"><select value={v.currency ?? "SAR"} onChange={(e) => set({ currency: e.target.value })} className="input">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Documents in"><select value={v.language ?? "en"} onChange={(e) => set({ language: e.target.value as "en" | "ar" })} className="input"><option value="en">English</option><option value="ar">Arabic</option></select></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Status"><select value={v.status ?? "active"} onChange={(e) => set({ status: e.target.value })} className="input">{[["active", "Active"], ["lead", "Not signed yet"], ["paused", "Paused"], ["past", "Past"]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          {lead && <Field label="Account manager"><select value={v.account_manager_id ?? ""} onChange={(e) => set({ account_manager_id: e.target.value || null })} className="input"><option value="">Nobody yet</option>{team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>}
        </div>
        <Field label="Notes for the team" className="sm:col-span-2"><textarea value={v.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} rows={3} dir="auto" className="input" /></Field>
      </div>
      <Err e={err} />
      <button disabled={p || !v.name} onClick={() => run(async () => { const r = await saveClient(v); if (r.ok) onDone?.(r.data); return r; })} className="btn-primary">{p ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} {v.id ? "Save details" : "Add client"}</button>
    </div>
  );
}

export function AddClientButton({ team, lead, prospects }: { team: Member[]; lead: boolean; prospects: { id: string; company: string }[] }) {
  const r = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-primary"><Plus size={16} /> Add client</button>
      {open && <Dialog title="Add a client" onClose={() => setOpen(false)}><ClientForm initial={{ name: "", country: "SA", currency: "SAR", language: "en", status: "active" }} team={team} lead={lead} prospects={prospects} onDone={(id) => r.push(`/clients/${id}`)} /></Dialog>}
    </>
  );
}

/** Invite someone to the client portal with just their email: picks or creates the client and the contact. */
export function PortalInviteButton({ clients, clientId, lead, compact }: { clients: { id: string; name: string }[]; clientId?: string; lead: boolean; compact?: boolean }) {
  const r = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ email: "", name: "", client_id: clientId ?? (clients[0]?.id ?? "new"), client_name: "", country: "SA", language: "en" });
  const [res, setRes] = useState<{ link: string; emailed: boolean; client_id: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [p, start] = useTransition();
  const isNew = !clientId && f.client_id === "new";
  return (
    <>
      <button onClick={() => { setOpen(true); setRes(null); setErr(null); }} className={compact ? "btn-ghost" : "btn-ghost"}><KeyRound size={15} /> Invite to portal</button>
      {open && (
        <Dialog title="Invite to the client portal" onClose={() => setOpen(false)}>
          {res ? (
            <div className="space-y-3 text-sm">
              <p className="flex items-center gap-2 text-zinc-200"><Check size={16} className="text-citron" /> {res.emailed ? `Invite emailed to ${f.email}.` : `The email didn't go out, so share this link with ${f.email} yourself.`}</p>
              <p className="text-zinc-400">The link lets them set a password and works for 7 days. You can also copy it:</p>
              <div className="flex gap-2"><input readOnly value={res.link} className="input flex-1 text-xs" /><button onClick={() => { navigator.clipboard.writeText(res.link); setCopied(true); }} className="btn-soft">{copied ? <Check size={15} /> : <Copy size={15} />}</button></div>
              <div className="flex justify-end gap-2"><button onClick={() => { setOpen(false); r.push(`/clients/${res.client_id}?tab=people`); }} className="btn-primary">Open the client</button></div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block"><span className="label mb-1 block">Email</span><input autoFocus type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="name@company.com" className="input" /></label>
                <label className="block"><span className="label mb-1 block">Their name</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Khalid Al Harbi" className="input" dir="auto" /></label>
              </div>
              {!clientId && (
                <label className="block"><span className="label mb-1 block">Client</span>
                  <select value={f.client_id} onChange={(e) => setF({ ...f, client_id: e.target.value })} className="input">
                    {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    {lead && <option value="new">New client…</option>}
                  </select></label>
              )}
              {(isNew || (!clientId && clients.length === 0)) && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="block sm:col-span-3"><span className="label mb-1 block">Company name</span><input value={f.client_name} onChange={(e) => setF({ ...f, client_name: e.target.value })} className="input" dir="auto" /></label>
                  <label className="block"><span className="label mb-1 block">Country</span><select value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} className="input"><option value="SA">Saudi Arabia</option><option value="EG">Egypt</option><option value="AE">UAE</option></select></label>
                  <label className="block"><span className="label mb-1 block">Portal language</span><select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })} className="input"><option value="en">English</option><option value="ar">Arabic</option></select></label>
                </div>
              )}
              <p className="text-xs text-zinc-500">They get an email with a link to set their password, then see their projects, documents, statement and can send requests or ask for a meeting.</p>
              {err && <p className="text-sm text-coral">{err}</p>}
              <div className="flex justify-end gap-2"><button onClick={() => setOpen(false)} className="btn-ghost">Cancel</button>
                <button disabled={p || !f.email.trim()} onClick={() => start(async () => {
                  const x = await quickPortalInvite({ email: f.email, name: f.name, client_id: clientId ?? (f.client_id && f.client_id !== "new" ? f.client_id : null), client_name: f.client_name, country: f.country, language: f.language });
                  if (!x.ok) return setErr(x.error); setErr(null); setRes(x.data); r.refresh();
                })} className="btn-primary">{p ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Send invite</button></div>
            </div>
          )}
        </Dialog>
      )}
    </>
  );
}

// ---------- Contacts and portal access ----------
type Contact = { id: string; name: string; title: string | null; email: string | null; phone: string | null; is_primary: boolean; signs_contracts: boolean; portal: { id: string; is_active: boolean; has_password: boolean; last_login_at: string | null; invited_at: string | null } | null };
export function ContactsPanel({ clientId, contacts }: { clientId: string; contacts: Contact[] }) {
  const [adding, setAdding] = useState(contacts.length === 0);
  const [link, setLink] = useState<{ id: string; url: string; emailed: boolean } | null>(null);
  const { err, p, run } = useRun();
  return (
    <div className="space-y-3">
      {contacts.map((c) => (
        <div key={c.id} className="rounded-2xl border border-line p-3">
          <div className="flex flex-wrap items-start gap-3">
            <Avatar name={c.name} size={36} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 font-medium" dir="auto">{c.name}{c.is_primary && <span className="chip bg-citron/15 py-0 text-[10px] text-citron"><Star size={10} /> Main contact</span>}{c.signs_contracts && <span className="chip border border-zinc-700 py-0 text-[10px] text-zinc-400">Signs contracts</span>}</div>
              {c.title && <div className="text-xs text-zinc-500" dir="auto">{c.title}</div>}
              <div className="mt-1 flex flex-wrap gap-3 text-xs text-zinc-400">{c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 hover:text-mineral"><Mail size={12} /> {c.email}</a>}{c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 hover:text-mineral"><Phone size={12} /> {c.phone}</a>}</div>
              <div className="mt-2 text-xs">
                {c.portal?.is_active ? (
                  <span className="text-citron">{c.portal.has_password ? `Portal access · ${c.portal.last_login_at ? `last in ${new Date(c.portal.last_login_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "hasn't signed in yet"}` : "Invited to the portal, hasn't set a password yet"}</span>
                ) : <span className="text-zinc-500">No portal access</span>}
              </div>
              {link?.id === c.id && (
                <div className="mt-2 rounded-xl bg-raised p-2.5 text-xs">
                  <div className="mb-1 text-zinc-300">{link.emailed ? `Invite emailed to ${c.email}. You can also share this link with them yourself:` : "The email didn't go out. Share this link with them yourself:"}</div>
                  <div className="flex items-center gap-2"><code className="min-w-0 flex-1 truncate text-zinc-400">{link.url}</code><button onClick={() => navigator.clipboard.writeText(link.url)} className="btn-ghost px-2 py-1 text-xs"><Copy size={12} /> Copy</button></div>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {c.email && (!c.portal?.is_active || !c.portal.has_password) && <button disabled={p} onClick={() => run(async () => { const r = await invitePortal(c.id); if (r.ok) setLink({ id: c.id, url: r.data.link, emailed: r.data.emailed }); return r; })} className="btn-soft py-1.5 text-xs"><KeyRound size={13} /> {c.portal ? "Resend invite" : "Invite to portal"}</button>}
              {c.portal?.is_active && c.portal.has_password && <button disabled={p} onClick={() => confirm(`Stop ${c.name}'s portal access? They're signed out straight away.`) && run(() => setPortalAccess(c.portal!.id, false))} className="btn-ghost py-1.5 text-xs"><UserX size={13} /> Remove access</button>}
              {c.portal && !c.portal.is_active && <button disabled={p} onClick={() => run(() => setPortalAccess(c.portal!.id, true))} className="btn-ghost py-1.5 text-xs"><UserCheck size={13} /> Restore access</button>}
              <EditContact clientId={clientId} c={c} />
            </div>
          </div>
        </div>
      ))}
      <Err e={err} />
      {adding ? <ContactForm clientId={clientId} onDone={() => setAdding(false)} /> : <button onClick={() => setAdding(true)} className="btn-soft"><Plus size={15} /> Add contact</button>}
    </div>
  );
}
function EditContact({ clientId, c }: { clientId: string; c: Contact }) {
  const [open, setOpen] = useState(false);
  const { p, run } = useRun();
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-ghost px-2 py-1.5 text-xs" aria-label="Edit contact"><PenLine size={13} /></button>
      {open && <Dialog title={`Edit ${c.name}`} onClose={() => setOpen(false)}>
        <ContactForm clientId={clientId} c={c} onDone={() => setOpen(false)} />
        <button disabled={p} onClick={() => confirm(`Remove ${c.name}? Their portal access ends too.`) && run(() => removeContact(c.id), () => setOpen(false))} className="mt-3 inline-flex items-center gap-1.5 text-sm text-coral"><Trash2 size={14} /> Remove contact</button>
      </Dialog>}
    </>
  );
}
function ContactForm({ clientId, c, onDone }: { clientId: string; c?: Contact; onDone: () => void }) {
  const [v, setV] = useState({ name: c?.name ?? "", title: c?.title ?? "", email: c?.email ?? "", phone: c?.phone ?? "", is_primary: c?.is_primary ?? false, signs_contracts: c?.signs_contracts ?? false });
  const { err, p, run } = useRun();
  return (
    <div className="rounded-2xl border border-dashed border-line p-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} dir="auto" placeholder="Name" className="input" />
        <input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} dir="auto" placeholder="Title, like Marketing Director" className="input" />
        <input value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} type="email" placeholder="Email" className="input" />
        <input value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} placeholder="Phone or WhatsApp" className="input" />
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-sm text-zinc-300">
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.is_primary} onChange={(e) => setV({ ...v, is_primary: e.target.checked })} className="accent-[#e5f06a]" /> Main contact</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.signs_contracts} onChange={(e) => setV({ ...v, signs_contracts: e.target.checked })} className="accent-[#e5f06a]" /> Signs contracts</label>
      </div>
      <Err e={err} />
      <button disabled={p || !v.name} onClick={() => run(() => saveContact({ ...v, id: c?.id, client_id: clientId }), onDone)} className="btn-soft mt-2"><Check size={15} /> Save contact</button>
    </div>
  );
}

// ---------- Projects ----------
type Milestone = { id: string; title: string; due_on: string | null; done_at: string | null; visible_to_client: boolean };
type Update = { id: string; body: string; link: string | null; visible_to_client: boolean; created_at: string; author: string | null; color: string | null };
type Project = { id: string; name: string; summary: string | null; status: string; due_on: string | null; starts_on: string | null; value: number | null; currency: string; services: string[]; account_manager_id: string | null; visible_to_client: boolean; milestones: Milestone[]; updates: Update[]; open_tasks: number };
export function ProjectsPanel({ clientId, projects, team, currency }: { clientId: string; projects: Project[]; team: Member[]; currency: string }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-4">
      {projects.map((p) => <ProjectCard key={p.id} clientId={clientId} p={p} team={team} />)}
      {adding ? <ProjectForm clientId={clientId} team={team} currency={currency} onDone={() => setAdding(false)} /> : <button onClick={() => setAdding(true)} className="btn-soft"><Plus size={15} /> New project</button>}
    </div>
  );
}
function ProjectCard({ clientId, p, team }: { clientId: string; p: Project; team: Member[] }) {
  const [edit, setEdit] = useState(false);
  const [ms, setMs] = useState("");
  const [upd, setUpd] = useState("");
  const [link, setLink] = useState("");
  const [visible, setVisible] = useState(true);
  const [email, setEmail] = useState(true);
  const { err, p: busy, run } = useRun();
  const done = p.milestones.filter((m) => m.done_at).length;
  const pct = p.milestones.length ? Math.round((done / p.milestones.length) * 100) : 0;
  const am = team.find((t) => t.id === p.account_manager_id);
  return (
    <div className="card p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold" dir="auto">{p.name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
            <span className={`chip py-0 text-[11px] ${p.status === "active" ? "bg-citron/15 text-citron" : "border border-zinc-700"}`}>{p.status === "delivered" ? "Delivered" : p.status === "paused" ? "Paused" : "Active"}</span>
            {am && <span className="inline-flex items-center gap-1"><Avatar name={am.name} color={am.color} size={16} /> {am.name.split(" ")[0]}</span>}
            {p.due_on && <span>Due {new Date(p.due_on).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>}
            {p.open_tasks > 0 && <Link href="/tasks" className="hover:text-mineral">{p.open_tasks} open task{p.open_tasks > 1 ? "s" : ""}</Link>}
            <span className="inline-flex items-center gap-1">{p.visible_to_client ? <><Eye size={12} /> Client can see it</> : <><EyeOff size={12} /> Hidden from client</>}</span>
          </div>
        </div>
        <button onClick={() => setEdit(!edit)} className="btn-ghost py-1.5 text-xs"><PenLine size={13} /> Edit</button>
      </div>
      {edit && <div className="mt-3"><ProjectForm clientId={clientId} team={team} currency={p.currency} p={p} onDone={() => setEdit(false)} /></div>}
      {p.summary && !edit && <p className="mt-2 text-sm text-zinc-400" dir="auto">{p.summary}</p>}

      <div className="mt-4">
        <div className="mb-1 flex justify-between text-xs text-zinc-500"><span>Progress</span><span>{done} of {p.milestones.length} milestones · {pct}%</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-citron transition-all" style={{ width: `${pct}%` }} /></div>
        <ul className="mt-3 space-y-1">
          {p.milestones.map((m) => (
            <li key={m.id} className="group flex items-center gap-2.5 rounded-lg px-1 py-1 text-sm hover:bg-white/[.02]">
              <button disabled={busy} onClick={() => run(() => toggleMilestone(m.id, !m.done_at))} aria-label={m.done_at ? "Mark not done" : "Mark done"} className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${m.done_at ? "border-citron bg-citron text-[#20211f]" : "border-zinc-600 hover:border-citron"}`}>{m.done_at && <Check size={13} />}</button>
              <span className={`flex-1 ${m.done_at ? "text-zinc-500 line-through" : ""}`} dir="auto">{m.title}</span>
              {m.due_on && <span className="text-xs text-zinc-500">{new Date(m.due_on).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>}
              <button onClick={() => run(() => editMilestone(m.id, { visible_to_client: !m.visible_to_client }))} title={m.visible_to_client ? "Client can see this" : "Hidden from the client"} className="text-zinc-600 hover:text-mineral">{m.visible_to_client ? <Eye size={13} /> : <EyeOff size={13} />}</button>
              <button onClick={() => run(() => editMilestone(m.id, { remove: true }))} className="hidden text-zinc-600 hover:text-coral group-hover:block" aria-label="Remove milestone"><Trash2 size={13} /></button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-2">
          <input value={ms} onChange={(e) => setMs(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && ms.trim()) run(() => addMilestones(p.id, ms.split(/[\n;]+/)), () => setMs("")); }} dir="auto" placeholder="Add milestones. Separate several with ;" className="input" />
          <button disabled={busy || !ms.trim()} onClick={() => run(() => addMilestones(p.id, ms.split(/[\n;]+/)), () => setMs(""))} className="btn-soft"><Plus size={15} /></button>
        </div>
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <div className="label mb-2">Updates</div>
        <textarea value={upd} onChange={(e) => setUpd(e.target.value)} rows={2} dir="auto" className="input text-sm" placeholder="Homepage design is ready for review. The menu and checkout come next week." />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link to show (Figma, staging site), optional" className="input min-w-[200px] flex-1 py-2 text-sm" />
          <label className="flex items-center gap-1.5 text-xs text-zinc-400"><input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} className="accent-[#e5f06a]" /> Client can see it</label>
          {visible && <label className="flex items-center gap-1.5 text-xs text-zinc-400"><input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} className="accent-[#e5f06a]" /> Email the client</label>}
          <button disabled={busy || !upd.trim()} onClick={() => run(() => postUpdate(p.id, upd, link || null, visible, visible && email), () => { setUpd(""); setLink(""); })} className="btn-soft py-2 text-sm"><Send size={14} /> Post</button>
        </div>
        <Err e={err} />
        <ol className="mt-3 space-y-3">
          {p.updates.map((u) => (
            <li key={u.id} className="flex gap-2.5 text-sm">
              <Avatar name={u.author ?? "?"} color={u.color} size={24} />
              <div className="min-w-0 flex-1"><div className="text-xs text-zinc-500">{u.author?.split(" ")[0]} · {new Date(u.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}{!u.visible_to_client && " · team only"}</div><p className="whitespace-pre-line" dir="auto">{u.body}</p>{u.link && <a href={u.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-blue hover:underline"><Link2 size={12} /> {u.link.replace(/^https:\/\//, "").slice(0, 60)}</a>}</div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
function ProjectForm({ clientId, team, currency, p, onDone }: { clientId: string; team: Member[]; currency: string; p?: Project; onDone: () => void }) {
  const [v, setV] = useState({ name: p?.name ?? "", summary: p?.summary ?? "", services: p?.services ?? [], account_manager_id: p?.account_manager_id ?? "", starts_on: p?.starts_on ?? "", due_on: p?.due_on ?? "", value: p?.value ?? "", currency: p?.currency ?? currency, status: p?.status ?? "active", visible_to_client: p?.visible_to_client ?? true, milestones: "" });
  const { err, p: busy, run } = useRun();
  return (
    <div className="rounded-2xl border border-dashed border-line p-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} dir="auto" placeholder="Project name" className="input sm:col-span-2" />
        <textarea value={v.summary} onChange={(e) => setV({ ...v, summary: e.target.value })} rows={2} dir="auto" placeholder="One or two lines on what this project delivers (the client sees this)" className="input sm:col-span-2" />
        <select value={v.account_manager_id} onChange={(e) => setV({ ...v, account_manager_id: e.target.value })} className="input"><option value="">Account manager</option>{team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <select value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })} className="input"><option value="active">Active</option><option value="paused">Paused</option><option value="delivered">Delivered</option></select>
        <label className="text-xs text-zinc-500">Starts<input type="date" value={v.starts_on ?? ""} onChange={(e) => setV({ ...v, starts_on: e.target.value })} className="input mt-1 [color-scheme:dark]" /></label>
        <label className="text-xs text-zinc-500">Due<input type="date" value={v.due_on ?? ""} onChange={(e) => setV({ ...v, due_on: e.target.value })} className="input mt-1 [color-scheme:dark]" /></label>
        <div className="flex gap-2"><input type="number" value={v.value ?? ""} onChange={(e) => setV({ ...v, value: e.target.value })} placeholder="Value" className="input" /><select value={v.currency} onChange={(e) => setV({ ...v, currency: e.target.value })} className="input w-24">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></div>
        <label className="flex items-center gap-2 text-sm text-zinc-300"><input type="checkbox" checked={v.visible_to_client} onChange={(e) => setV({ ...v, visible_to_client: e.target.checked })} className="accent-[#e5f06a]" /> Show in the client portal</label>
        {!p && <textarea value={v.milestones} onChange={(e) => setV({ ...v, milestones: e.target.value })} rows={3} dir="auto" placeholder={"Milestones, one per line\nDiscovery\nDesign\nBuild\nLaunch"} className="input sm:col-span-2" />}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">{SERVICES.map((s) => <button key={s} onClick={() => setV({ ...v, services: v.services.includes(s) ? v.services.filter((x) => x !== s) : [...v.services, s] })} className={`chip py-1 text-xs ${v.services.includes(s) ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>{s}</button>)}</div>
      <Err e={err} />
      <div className="mt-3 flex gap-2">
        <button disabled={busy || !v.name} onClick={() => run(async () => {
          const r = await saveProject({ id: p?.id, client_id: clientId, name: v.name, summary: v.summary, services: v.services, account_manager_id: v.account_manager_id || null, starts_on: v.starts_on || null, due_on: v.due_on || null, value: v.value ? Number(v.value) : null, currency: v.currency, status: v.status, visible_to_client: v.visible_to_client });
          if (r.ok && !p && v.milestones.trim()) await addMilestones(r.data, v.milestones.split("\n"));
          return r;
        }, onDone)} className="btn-primary"><Check size={15} /> {p ? "Save project" : "Create project"}</button>
        <button onClick={onDone} className="btn-ghost">Cancel</button>
      </div>
    </div>
  );
}

// ---------- Requests ----------
type Req = { id: string; title: string; body: string; kind: string; priority: string; status: string; created_at: string; links: string[]; project: string | null; from_name: string | null; task_id: string | null; doc_number: string | null; doc_id: string | null;
  comments: { id: string; body: string; created_at: string; who: string; staff: boolean }[] };
const REQ_STATUS: [string, string][] = [["open", "New"], ["in_progress", "Working on it"], ["waiting_client", "Waiting for the client"], ["done", "Done"], ["declined", "Won't do"]];
export function RequestsPanel({ requests, team, lead }: { requests: Req[]; team: Member[]; lead: boolean }) {
  const [filter, setFilter] = useState<"open" | "all">("open");
  const list = requests.filter((r) => filter === "all" || !["done", "declined"].includes(r.status));
  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">{(["open", "all"] as const).map((f) => <button key={f} onClick={() => setFilter(f)} className={`chip py-1.5 ${filter === f ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>{f === "open" ? `Open · ${requests.filter((r) => !["done", "declined"].includes(r.status)).length}` : `All · ${requests.length}`}</button>)}</div>
      {list.length === 0 && <p className="py-6 text-center text-sm text-zinc-500">{filter === "open" ? "Nothing waiting. Requests the client sends from the portal show up here." : "No requests yet."}</p>}
      {list.map((r) => <RequestCard key={r.id} r={r} team={team} lead={lead} />)}
    </div>
  );
}
function RequestCard({ r, team, lead }: { r: Req; team: Member[]; lead: boolean }) {
  const [reply, setReply] = useState("");
  const [assignee, setAssignee] = useState("");
  const { err, p, run } = useRun();
  return (
    <div className={`rounded-2xl border p-4 ${r.priority === "urgent" && !["done", "declined"].includes(r.status) ? "border-coral/50" : "border-line"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 font-medium" dir="auto">{r.priority === "urgent" && <span className="chip bg-coral/15 py-0 text-[10px] text-coral">Urgent</span>}<span className="chip border border-zinc-700 py-0 text-[10px] text-zinc-400">{({ edit: "Edit", question: "Question", new_work: "New work", bug: "Something broken" } as Record<string, string>)[r.kind]}</span>{r.title}</div>
          <div className="text-xs text-zinc-500">{r.from_name ?? "Client"} · {new Date(r.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}{r.project ? ` · ${r.project}` : ""}{r.doc_number ? <> · <Link href={`/docs/${r.doc_id}`} className="text-blue hover:underline">{r.doc_number}</Link></> : null}</div>
        </div>
        <select value={r.status} disabled={p} onChange={(e) => run(() => setRequestStatus(r.id, e.target.value))} className="input w-auto rounded-full py-1.5 text-sm">{REQ_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm text-zinc-300" dir="auto">{r.body}</p>
      {r.links.length > 0 && <div className="mt-1 flex flex-wrap gap-2">{r.links.map((l) => <a key={l} href={l} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-blue hover:underline"><Link2 size={12} /> {l.replace(/^https:\/\//, "").slice(0, 50)}</a>)}</div>}
      {r.comments.length > 0 && (
        <ol className="mt-3 space-y-2 border-l-2 border-line pl-3">
          {r.comments.map((c) => <li key={c.id} className="text-sm"><span className={`text-xs ${c.staff ? "text-citron" : "text-blue"}`}>{c.who}</span><span className="text-xs text-zinc-600"> · {new Date(c.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span><p className="whitespace-pre-line" dir="auto">{c.body}</p></li>)}
        </ol>
      )}
      <div className="mt-3 flex gap-2">
        <input value={reply} onChange={(e) => setReply(e.target.value)} dir="auto" placeholder="Reply to the client (they get an email)" className="input" />
        <button disabled={p || !reply.trim()} onClick={() => run(() => replyToRequest(r.id, reply), () => setReply(""))} className="btn-soft"><Send size={15} /></button>
      </div>
      {!r.task_id && !["done", "declined"].includes(r.status) && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          {lead && <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className="input w-auto rounded-full py-1 text-xs"><option value="">Me</option>{team.map((t) => <option key={t.id} value={t.id}>{t.name.split(" ")[0]}</option>)}</select>}
          <button disabled={p} onClick={() => run(() => requestToTask(r.id, assignee || null))} className="btn-ghost py-1 text-xs"><ListChecks size={13} /> Make it a task</button>
        </div>
      )}
      {r.task_id && <div className="mt-2 text-xs text-zinc-500"><ListChecks size={12} className="inline" /> On the task list</div>}
      <Err e={err} />
    </div>
  );
}

// ---------- Meetings ----------
type Meet = { id: string; topic: string; details: string | null; mode: string; options: string[]; minutes: number; status: string; confirmed_at: string | null; created_at: string; from_name: string | null; staff_note: string | null };
export function MeetingsPanel({ meetings }: { meetings: Meet[] }) {
  if (!meetings.length) return <p className="py-6 text-center text-sm text-zinc-500">No meeting requests yet. Clients ask for one from the portal, with up to three times that suit them.</p>;
  return <div className="space-y-3">{meetings.map((m) => <MeetingCard key={m.id} m={m} />)}</div>;
}
const fmtWhen = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" }).format(new Date(d));
function MeetingCard({ m }: { m: Meet }) {
  const [pick, setPick] = useState(m.options[0] ?? "");
  const [custom, setCustom] = useState("");
  const [link, setLink] = useState("");
  const [loc, setLoc] = useState("");
  const [note, setNote] = useState("");
  const { err, p, run } = useRun();
  const open = m.status === "requested";
  return (
    <div className={`rounded-2xl border p-4 ${open ? "border-blue/40" : "border-line"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><div className="font-medium" dir="auto">{m.topic}</div><div className="text-xs text-zinc-500">{m.from_name ?? "Client"} · {m.minutes} min · {({ online: "Online", in_person: "In person", phone: "Phone" } as Record<string, string>)[m.mode]}</div></div>
        <span className={`chip py-0.5 text-[11px] ${open ? "bg-blue/15 text-blue" : m.status === "confirmed" ? "bg-citron/15 text-citron" : "border border-zinc-700 text-zinc-500"}`}>{({ requested: "Needs a time", confirmed: "Confirmed", declined: "Declined", cancelled: "Cancelled" } as Record<string, string>)[m.status]}</span>
      </div>
      {m.details && <p className="mt-2 text-sm text-zinc-400" dir="auto">{m.details}</p>}
      {m.status === "confirmed" && m.confirmed_at && <p className="mt-2 text-sm text-citron"><CalendarCheck size={14} className="inline" /> {fmtWhen(m.confirmed_at)} Cairo time</p>}
      {open && (
        <div className="mt-3 space-y-2">
          <div className="label">Times that suit them (Cairo time)</div>
          <div className="flex flex-wrap gap-1.5">
            {m.options.map((o) => <button key={o} onClick={() => { setPick(o); setCustom(""); }} className={`chip py-1.5 ${pick === o && !custom ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-300"}`}>{pick === o && !custom && <Check size={12} />}{fmtWhen(o)}</button>)}
          </div>
          <label className="block text-xs text-zinc-500">Or another time<input type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)} className="input mt-1 [color-scheme:dark]" /></label>
          {m.mode === "online" ? <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Meeting link (Google Meet, Zoom), https://" className="input" /> : <input value={loc} onChange={(e) => setLoc(e.target.value)} placeholder={m.mode === "phone" ? "Number we'll call" : "Where"} className="input" />}
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note to the client (optional)" className="input" />
          <div className="flex flex-wrap gap-2">
            <button disabled={p || (!pick && !custom)} onClick={() => run(() => confirmMeeting(m.id, custom ? new Date(custom).toISOString() : pick, { link, location: loc, note }))} className="btn-primary"><CalendarCheck size={15} /> Confirm and email them</button>
            <button disabled={p} onClick={() => run(() => declineMeeting(m.id, note))} className="btn-ghost"><CalendarX size={15} /> Ask for other times</button>
          </div>
          <Err e={err} />
        </div>
      )}
    </div>
  );
}
