import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Globe, Briefcase as Linkedin, Phone, Mail, ArrowLeft, ArrowRight, MessageCircle, Building2, FileText } from "lucide-react";
import { NewDoc } from "@/components/new-doc";
import { templateLists } from "@/lib/biz";
import { getMe, isLead } from "@/lib/me";
import { q, one } from "@/lib/db";
import { members, settings, emailScope, taskScope } from "@/lib/data";
import { addContact, logCall, addTask, addEvent, updateDeal, type Note } from "@/app/actions";
import { Notes } from "@/components/notes";
import { Section, Avatar, Empty } from "@/components/ui";
import { StagePicker, HeroToggle, OwnerSelect, DoNotContact } from "@/components/prospect-actions";
import { ResearchForm } from "@/components/research-form";
import { Composer } from "@/components/composer";
import { OutreachProvider } from "@/components/outreach-context";
import { prefsFor, languageFor, nextInQueue } from "@/lib/outreach";
import { ScheduledEmail } from "@/components/scheduled-email";
import { TaskCheck } from "@/components/task-check";
import { ago, dayTime, isArabic, langOf } from "@/lib/format";
import { stageOf, invalidReasonLabel, type Stage } from "@/lib/types";

export const dynamic = "force-dynamic";

const KIND: Record<string, string> = { researched: "Researched", email_sent: "Sent first email", follow_up_sent: "Follow-up sent", reply: "Got a reply", meeting: "Meeting booked", proposal: "Proposal sent", won: "Won", lost: "Lost", stage: "Moved stage", call: "Call", note: "Note", hero_picked: "Picked as hero" };

const BRIEF_LABEL: Record<string, string> = { draft: "Draft", sent: "With Amir", approved: "Approved", changes: "Changes asked", parked: "Parked" };

export default async function ProspectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ dup?: string }> }) {
  const me = await getMe();
  const { id } = await params;
  const sp = await searchParams;
  const p = await one(`select p.*, m.full_name owner_name, m.color owner_color from prospects p left join members m on m.user_id = p.owner_id where p.id = $1`, [id]);
  if (!p) notFound();
  const [r, contacts, emails, acts, tasks, team, cfg, notes] = await Promise.all([
    one("select * from research where prospect_id = $1", [id]),
    q("select * from contacts where prospect_id = $1 order by is_primary desc, created_at", [id]),
    q(`select e.*, m.full_name sender_name from emails e left join members m on m.user_id = e.sender_id where e.prospect_id = $1 and ${emailScope(me)} order by coalesce(e.sent_at, e.scheduled_at, e.created_at)`, [id]),
    q("select a.*, m.full_name, m.color from activities a left join members m on m.user_id = a.actor_id where a.prospect_id = $1 order by a.created_at desc limit 40", [id]),
    q(`select * from tasks t where t.prospect_id = $1 and ${taskScope(me)} order by t.status = 'done', t.due_at nulls last`, [id]),
    members(), settings(),
    q<Note>(`select n.id, n.body, n.pinned, n.author_id, m.full_name author_name, m.color author_color, n.created_at, n.updated_at
             from notes n left join members m on m.user_id = n.author_id where n.prospect_id = $1 order by n.pinned desc, n.created_at desc`, [id]),
  ]);
  if (!isLead(me.role) && p.owner_id !== me.user_id) notFound(); // Shahd and Osama see only the prospects given to them
  const canEdit = isLead(me.role) || p.owner_id === me.user_id;
  const briefs = isLead(me.role) ? await q<{ id: string; why_them: string; status: string }>("select id, why_them, status from prospect_briefs where prospect_id = $1 order by created_at desc limit 5", [id]) : [];
  const defaultTo = contacts.find((c) => c.email)?.email ?? p.emails?.[0] ?? "";
  const saved = (await q<{ ai_model: string; subject: string; body: string }>("select ai_model, subject, body from emails where prospect_id = $1 and status = 'draft' and ai_model like 'earlier-app:%' order by ai_model desc", [id])).map((d) => ({ lang: d.ai_model.split(":")[1], subject: d.subject, body: d.body }));
  const client = await one<{ id: string; status: string }>("select id, status from clients where prospect_id = $1", [id]);
  const docsFor = client ? await q<{ id: string; kind: string; number: string; status: string; title: string }>("select id, kind, number, status, title from docs where client_id = $1 and not is_template order by created_at desc limit 5", [client.id]) : [];
  const lists = isLead(me.role) ? await templateLists() : null;
  const sent = emails.filter((e) => e.status !== "scheduled" && e.status !== "cancelled" && e.status !== "draft");
  const scheduled = emails.filter((e) => e.status === "scheduled");
  const [prefs, next] = await Promise.all([prefsFor(me.user_id), nextInQueue(me.user_id, id)]);
  // Once a first email has gone, its language is the thread's language; before that, the one picked for this company or the person's own default.
  const firstOut = sent.find((e) => e.direction === "out" && e.step === 0 && e.status === "sent");
  const threadLang = firstOut ? langOf(`${firstOut.subject ?? ""}\n${firstOut.body ?? ""}`) : null;
  const language = threadLang ?? languageFor(r, prefs);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/prospects" className="inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-mineral"><ArrowLeft size={15} /> Prospects</Link>
        {next && (
          <Link href={`/prospects/${next.id}`} className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm text-zinc-300 hover:border-zinc-400 hover:text-mineral" title="The next company in your list that still needs a first email">
            <span className="text-zinc-500">Next to contact</span> <span className="truncate" dir="auto">{next.company}</span> <ArrowRight size={14} className="shrink-0" />
          </Link>
        )}
      </div>
      {sp.dup && <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-200">This company was already in the list, so I opened it for you.</p>}

      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="h1 break-words">{p.company}</h1>
            <div className="mt-2 flex flex-wrap gap-3 text-sm text-zinc-400">
              {p.website && <a href={p.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-mineral"><Globe size={14} /> {p.domain}</a>}
              {p.linkedin && <a href={p.linkedin} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-mineral"><Linkedin size={14} /> LinkedIn</a>}
              {(p.socials ?? []).slice(0, 4).map((s: string) => <a key={s} href={s} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-mineral"><ExternalLink size={13} /> {new URL(s).hostname.replace("www.", "").split(".")[0]}</a>)}
              <span>{[p.city, p.country, p.industry].filter(Boolean).join(" · ")}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {client && <Link href={`/clients/${client.id}`} className="btn-ghost py-1.5 text-sm"><Building2 size={14} /> {client.status === "lead" ? "Client (not signed yet)" : "Client page"}</Link>}
            {lists && ["replied", "meeting", "proposal", "won"].includes(p.stage) && <NewDoc clients={client ? [{ id: client.id, name: p.company }] : []} prospects={client ? [] : [{ id, company: p.company }]} defaultKind="quote" label="Make a quote" className="btn-primary py-1.5 text-sm" templates={lists.templates} contractTemplates={lists.contractTemplates} defaultClient={client?.id} defaultProspect={client ? undefined : id} language={isArabic(p.company) ? "ar" : "en"} />}
            {canEdit && <HeroToggle id={id} on={p.is_hero} idea={p.hero_idea} />}
            {isLead(me.role) ? <OwnerSelect id={id} owner={p.owner_id} team={team} /> : p.owner_id ? <span className="inline-flex items-center gap-2 text-sm"><Avatar name={p.owner_name} color={p.owner_color} size={24} /> {p.owner_name}</span> : null}
          </div>
        </div>
        {p.is_hero && p.hero_idea && <p className="mt-3 rounded-xl bg-amber-300/10 p-3 text-sm text-amber-100">Hero idea: {p.hero_idea}</p>}
        <div className="mt-4">{canEdit ? <StagePicker id={id} stage={p.stage as Stage} invalidReason={p.invalid_reason} /> : <p className="muted">Only {p.owner_name} or a lead can move this prospect.</p>}</div>
        {docsFor.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{docsFor.map((d) => <Link key={d.id} href={`/docs/${d.id}`} className="chip border border-blue/40 py-1 text-xs text-blue hover:border-blue"><FileText size={12} /> {d.number} · {d.status}</Link>)}</div>}
        <div className="mt-3 flex flex-wrap gap-2 text-xs text-zinc-400">
          {(p.emails ?? []).map((e: string) => <span key={e} className="chip bg-raised"><Mail size={12} /> {e}</span>)}
          {(p.phones ?? []).map((e: string) => <a key={e} href={`tel:${e.replace(/[^\d+]/g, "")}`} className="chip bg-raised"><Phone size={12} /> {e}</a>)}
          {p.whatsapp && <a href={`https://wa.me/${p.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="chip bg-emerald-500/10 text-emerald-300"><MessageCircle size={12} /> WhatsApp</a>}
          {canEdit && <DoNotContact id={id} value={p.do_not_contact} />}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Section title={`Notes${notes.length ? ` · ${notes.length}` : ""}`}>
            <Notes prospectId={id} initial={JSON.parse(JSON.stringify(notes))} meId={me.user_id} isLead={isLead(me.role)} />
          </Section>
          <OutreachProvider language={language} initial={{ checks: r?.checks ?? {}, notes: r?.notes ?? "", offers: r?.opportunities?.length ? r.opportunities : [] }}>
            <Section title="1 · Research">
              {p.main_pain && <p className="mb-3 rounded-xl bg-raised p-3 text-sm text-zinc-300" dir="auto"><span className="text-zinc-500">Earlier research: </span>{p.main_pain}</p>}
              {canEdit ? <ResearchForm id={id} /> : <p className="muted">{r?.notes ?? "No research yet."}</p>}
              {p.legacy_notes && <details className="mt-3 text-xs text-zinc-500"><summary className="cursor-pointer">Notes from the earlier research tool</summary><pre className="mt-2 whitespace-pre-wrap font-sans" dir="auto">{p.legacy_notes}</pre></details>}
            </Section>

            <Section title={firstOut ? "2 · Email" : "2 · Write and send"}>
              {!canEdit ? <p className="muted">Only {p.owner_name ?? "the owner"} or a lead can write to them.</p>
                : !firstOut ? <Composer id={id} defaultTo={defaultTo} blocked={p.do_not_contact} followUpDays={cfg.followUpDays} saved={saved} tone={prefs.tone} autoFollowUp={prefs.auto_follow_up} next={next} />
                : (
                  <>
                    <p className="muted">First email sent {ago(firstOut.sent_at)} in {threadLang === "ar" ? "Arabic" : "English"}{scheduled.length ? ". Follow-ups waiting to go are below." : ". The conversation is further down."}</p>
                    {next && (
                      <Link href={`/prospects/${next.id}`} className={`mt-3 w-full justify-center py-3 sm:w-auto ${Date.now() - new Date(firstOut.sent_at).getTime() < 3600e3 ? "btn-primary" : "btn-ghost"}`}>
                        <span className="truncate" dir="auto">Next to contact: {next.company}</span> <ArrowRight size={16} className="shrink-0" />
                      </Link>
                    )}
                    {next && <p className="mt-1.5 text-xs text-zinc-500">{next.left - 1 > 0 ? `${next.left - 1} more after that in your list to contact.` : "That's the last one in your list to contact."}</p>}
                    <details className="mt-3">
                      <summary className="cursor-pointer text-sm text-brand">Write another email</summary>
                      <div className="mt-3"><Composer id={id} defaultTo={defaultTo} blocked={p.do_not_contact} followUpDays={cfg.followUpDays} tone={prefs.tone} autoFollowUp={false} next={next} /></div>
                    </details>
                  </>
                )}
              {scheduled.length > 0 && <div className="mt-4 space-y-2">{scheduled.map((e) => <ScheduledEmail key={e.id} e={{ id: e.id, subject: e.subject, body: e.body, step: e.step, lang_fix: e.lang_fix, scheduled_at: new Date(e.scheduled_at).toISOString() }} prospectId={id} threadLang={threadLang} />)}</div>}
            </Section>
          </OutreachProvider>

          <Section title="Conversation">
            {sent.length === 0 ? <Empty>No emails yet.</Empty> : (
              <div className="space-y-3">
                {sent.map((e) => (
                  <div key={e.id} className={`rounded-2xl p-3 text-sm ${e.direction === "in" ? "mr-6 bg-raised" : "ml-6 bg-brand/10"}`}>
                    <div className="mb-1 flex justify-between gap-2 text-[11px] text-zinc-400">
                      <span>{e.direction === "in" ? e.from_addr : `${e.sender_name ?? e.from_addr} → ${e.to_addr}`}</span>
                      <span>{e.status === "failed" ? <span className="text-rose-300">Failed</span> : ago(e.sent_at ?? e.created_at)}</span>
                    </div>
                    <div className="font-medium">{e.subject}</div>
                    <p dir={isArabic(e.body ?? "") ? "rtl" : "ltr"} className="mt-1 whitespace-pre-wrap text-zinc-300">{(e.body ?? "").slice(0, 1500)}</p>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Section title="Deal">
            <form action={updateDeal.bind(null, id)} className="grid grid-cols-3 gap-2">
              <input name="deal_value" type="number" defaultValue={p.deal_value ?? ""} placeholder="Value" className="input col-span-2" />
              <select name="currency" defaultValue={p.currency} className="input"><option>SAR</option><option>EGP</option><option>USD</option></select>
              <div className="col-span-3"><label className="label">Next action</label><input type="datetime-local" name="next_action_at" className="input" /></div>
              <button className="btn-soft col-span-3" disabled={!canEdit}>Save</button>
            </form>
          </Section>

          <Section title="Contacts">
            {contacts.map((c) => (
              <div key={c.id} className="mb-2 text-sm"><div className="font-medium">{c.name}{c.is_primary && <span className="ml-1 text-[10px] text-brand">main</span>}</div><div className="text-xs text-zinc-500">{[c.title, c.email, c.phone].filter(Boolean).join(" · ")}</div></div>
            ))}
            <details className="text-sm"><summary className="cursor-pointer text-brand">Add contact</summary>
              <form action={addContact.bind(null, id)} className="mt-2 grid gap-2">
                <input name="name" placeholder="Name" className="input" required /><input name="title" placeholder="Role" className="input" />
                <input name="email" placeholder="Email" className="input" /><input name="phone" placeholder="Phone" className="input" />
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="is_primary" className="accent-brand" /> Main contact</label>
                <button className="btn-soft">Add</button>
              </form>
            </details>
          </Section>

          <Section title="Call or WhatsApp">
            <form action={logCall.bind(null, id)} className="grid gap-2">
              <select name="outcome" className="input"><option value="no_answer">No answer</option><option value="talked">Talked, not now</option><option value="interested">Interested</option><option value="wrong_person">Wrong person</option></select>
              <input name="note" placeholder="What happened?" className="input" />
              <button className="btn-soft" disabled={!canEdit}>Log it</button>
            </form>
          </Section>

          <Section title="Book a meeting">
            <form action={addEvent} className="grid gap-2">
              <input type="hidden" name="prospect_id" value={id} />
              <input name="title" defaultValue={`Call with ${p.company}`} className="input" />
              <div className="grid grid-cols-3 gap-2"><input type="datetime-local" name="starts_at" required className="input col-span-2" /><select name="minutes" className="input"><option>30</option><option>45</option><option>60</option></select></div>
              <input name="location" placeholder="Google Meet link or address" className="input" />
              <button className="btn-soft">Add to calendar</button>
            </form>
          </Section>

          <Section title="Tasks">
            {tasks.length === 0 && <p className="muted">No tasks on this prospect.</p>}
            {tasks.map((t) => <div key={t.id} className="flex gap-2 py-1 text-sm"><TaskCheck id={t.id} done={t.status === "done"} /><Link href={`/tasks?open=${t.id}`} className={`hover:text-mineral ${t.status === "done" ? "text-zinc-500 line-through" : ""}`}>{t.title}</Link></div>)}
            {isLead(me.role) && (
              <form action={addTask} className="mt-2 flex gap-2">
                <input type="hidden" name="prospect_id" value={id} /><input type="hidden" name="back" value={`/prospects/${id}`} />
                <input type="hidden" name="assignee_id" value={p.owner_id ?? me.user_id} />
                <input name="title" placeholder={p.owner_name ? `Task for ${p.owner_name.split(" ")[0]}` : "Add a task"} className="input" required /><button className="btn-soft">Add</button>
              </form>
            )}
          </Section>

          {isLead(me.role) && (
            <Section title="Brief for Amir">
              {briefs.length === 0 ? <p className="muted mb-2">Worth special effort? Tell Amir why, and what to prepare before anyone contacts them.</p> : (
                <ul className="mb-2 space-y-1.5">{briefs.map((b) => <li key={b.id}><Link href={`/briefs?open=${b.id}`} className="flex items-center justify-between gap-2 text-sm hover:text-mineral"><span className="truncate">{b.why_them}</span><span className="chip shrink-0 bg-raised text-[11px] text-zinc-400">{BRIEF_LABEL[b.status] ?? b.status}</span></Link></li>)}</ul>
              )}
              <Link href={`/briefs?new=${id}`} className="btn-soft text-sm">{briefs.length ? "Write another brief" : "Write a brief"}</Link>
            </Section>
          )}

          <Section title="Activity">
            <ul className="space-y-2">
              {acts.filter((a) => a.kind !== "note").map((a) => (
                <li key={a.id} className="flex gap-2 text-sm">
                  <Avatar name={a.full_name ?? "System"} color={a.color} size={22} />
                  <div className="min-w-0"><span className="text-zinc-300">{KIND[a.kind] ?? a.kind}</span>{a.points > 0 && <span className="ml-1 text-[11px] text-brand">+{a.points}</span>}
                    {a.meta?.note && <div className="text-xs text-zinc-400">{a.meta.note}</div>}
                    {a.meta?.to && a.kind === "stage" && <div className="text-xs text-zinc-500">{a.meta.from ? `${stageOf(a.meta.from).label} → ` : ""}{stageOf(a.meta.to).label}{invalidReasonLabel(a.meta.reason) ? ` · ${invalidReasonLabel(a.meta.reason)}` : ""}</div>}
                    <div className="text-[11px] text-zinc-600">{dayTime(a.created_at)}</div></div>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}
