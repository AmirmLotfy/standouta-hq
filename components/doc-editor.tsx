"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Send, Eye, Copy, FileSignature, Receipt, MoreHorizontal, Plus, Trash2, ChevronUp, ChevronDown, PenLine, Check, X, Loader2,
  ExternalLink, Ban, CircleDollarSign, Languages, ListPlus, CalendarRange, FileText, Link2, History, ShieldCheck, ShieldAlert, Clock3, BookmarkPlus, LayoutTemplate,
} from "lucide-react";
import { DocPaper } from "@/components/doc-paper";
import {
  totals, lineTotal, milestoneSum, fmtMoney, CURRENCIES, MILESTONE_PRESETS, MILESTONE_AR, STATUS_LABEL, STATUS_TONE, KIND_LABEL, vatFor,
  type Doc, type DocItem, type Milestone, type Phase, type Company, type DocClient,
} from "@/lib/docs";
import {
  saveDoc, aiDraftDoc, convertDoc, duplicateDoc, deleteDraft, setDocStatus, prepareSend, aiCoverEmail, sendDoc, recordPayment, requestApproval, decideApproval,
  saveAsTemplate, renameTemplate, deleteTemplate, type DocPatch,
} from "@/app/biz-actions";

type ClientOpt = { id: string; name: string; country: string; currency: string; language: "en" | "ar"; client: DocClient };
type CatalogItem = { id: string; name: string; name_ar: string | null; description: string | null; description_ar: string | null; unit: string; price: number | null; currency: string };
type Ev = { kind: string; note: string | null; created_at: string; who: string | null };
type Related = { id: string; kind: string; number: string; title: string; status: string };

export function DocEditor({ initial, company, clients, projects, catalog, events, related, canMoney, siteUrl, isOwner, requester, meId, approvers, moneyAccounts = [] }: {
  initial: Doc; company: Company; clients: ClientOpt[]; projects: { id: string; name: string; client_id: string | null }[]; catalog: CatalogItem[];
  events: Ev[]; related: Related[]; canMoney: boolean; siteUrl: string; isOwner: boolean; requester: string | null; meId: string; approvers: { id: string; name: string }[]; moneyAccounts?: { id: string; name: string; currency: string | null }[];
}) {
  const router = useRouter();
  const [doc, setDoc] = useState<Doc>(initial);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [modal, setModal] = useState<null | "send" | "pay" | "more">(null);
  const [busy, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(doc);
  latest.current = doc;

  const locked = ["accepted", "signed", "paid", "partial", "void"].includes(doc.status);
  const client = clients.find((c) => c.id === doc.client_id) ?? null;
  const t = totals(doc);
  const money = (v: number) => fmtMoney(v, doc.currency);
  const msum = milestoneSum(doc.milestones);
  const ar = doc.language === "ar";
  const blanks = doc.kind === "contract" ? [...new Set((doc.body ?? "").match(/\{\{[a-z_]+\}\}/g) ?? [])] : [];

  const save = async () => {
    const d = latest.current;
    setSaving("saving");
    const patch: DocPatch = { title: d.title, language: d.language, currency: d.currency, intro: d.intro, items: d.items, discount: d.discount, vat_pct: d.vat_pct, milestones: d.milestones, timeline: d.timeline, terms: d.terms, body: d.body, issue_date: d.issue_date, due_date: d.due_date, client_id: d.client_id, project_id: d.project_id };
    const r = await saveDoc(d.id, patch);
    if (!r.ok) { setSaving("error"); setErr(r.error); return false; }
    setSaving("saved"); setDirty(false); setErr(null);
    if (d.approval_status === "approved" || Object.keys(d.approvals ?? {}).length) setDoc((x) => ({ ...x, approval_status: "none", approvals: {} })); // editing clears approvals; the server re-checks
    return true;
  };
  const set = (patch: Partial<Doc>) => {
    setDoc((d) => ({ ...d, ...patch }));
    setDirty(true); setSaving("idle");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, 1200);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); if (timer.current) clearTimeout(timer.current); save(); } };
    const onLeave = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener("keydown", onKey); window.addEventListener("beforeunload", onLeave);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("beforeunload", onLeave); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);

  const setItems = (items: DocItem[]) => set({ items });
  const setItem = (i: number, patch: Partial<DocItem>) => setItems(doc.items.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  const move = (i: number, dir: -1 | 1) => { const a = [...doc.items]; const j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setItems(a); };
  const addFromCatalog = (id: string) => {
    const c = catalog.find((x) => x.id === id);
    if (!c) return;
    const item: DocItem = { name: ar && c.name_ar ? c.name_ar : c.name, description: (ar ? c.description_ar : c.description) ?? undefined, qty: 1, unit: c.unit, price: c.price != null && c.currency === doc.currency ? Number(c.price) : 0 };
    setItems([...doc.items.filter((x) => x.name || x.price), item]);
  };
  const pickClient = (id: string) => {
    const c = clients.find((x) => x.id === id);
    if (!c) return set({ client_id: null });
    set({ client_id: c.id, currency: c.currency, vat_pct: vatFor(c.country), language: c.language, project_id: null });
  };
  const run = (fn: () => Promise<void>) => start(async () => { if (dirty) { if (timer.current) clearTimeout(timer.current); if (!(await save())) return; } await fn(); });

  const kindIcon = doc.kind === "invoice" ? Receipt : doc.kind === "contract" ? FileSignature : FileText;
  const KindIcon = kindIcon;

  return (
    <div className="-mx-4 -mt-6 md:-mx-8 md:-mt-10">
      {/* Top bar */}
      <div className="sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b border-line bg-ink/95 px-4 py-3 backdrop-blur md:px-8">
        <Link href="/docs" className="rounded-full p-2 text-zinc-400 hover:bg-raised hover:text-mineral" aria-label="Back to documents"><ArrowLeft size={18} /></Link>
        <KindIcon size={18} className="text-citron" />
        <div className="min-w-0">
          <div className="flex items-center gap-2"><span className="font-semibold tabular-nums">{doc.number}</span><span className={`chip py-0.5 text-[11px] ${STATUS_TONE[doc.status]}`}>{STATUS_LABEL[doc.status]}</span></div>
          <div className="truncate text-xs text-zinc-500">{doc.is_template ? <><LayoutTemplate size={11} className="inline" /> Template: {doc.template_name}</> : <>{client?.name ?? "No client yet"} · {KIND_LABEL[doc.kind].en}</>}</div>
        </div>
        <span className="ml-2 hidden items-center gap-1.5 text-xs text-zinc-500 sm:flex">
          {saving === "saving" ? <><Loader2 size={12} className="animate-spin" /> Saving</> : saving === "error" ? <span className="text-coral">Not saved</span> : dirty ? "Unsaved changes" : saving === "saved" ? <><Check size={12} className="text-citron" /> Saved</> : null}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex rounded-full border border-line p-1 xl:hidden">
            {(["edit", "preview"] as const).map((v) => <button key={v} onClick={() => setView(v)} className={`rounded-full px-3 py-1 text-sm capitalize ${view === v ? "bg-mineral text-[#20211f]" : "text-zinc-400"}`}>{v}</button>)}
          </div>
          {doc.status !== "draft" && <a href={`${siteUrl}/d/${doc.public_token}`} target="_blank" rel="noreferrer" className="btn-ghost hidden md:inline-flex" title="Open what the client sees"><Eye size={15} /> Client view</a>}
          {doc.kind === "invoice" && canMoney && ["sent", "viewed", "partial"].includes(doc.status) && <button onClick={() => setModal("pay")} className="btn-ghost"><CircleDollarSign size={15} /> Payment</button>}
          {doc.is_template ? null : doc.approval_status !== "approved" ? (
            doc.approval_status === "pending" && doc.approvals?.[meId]
              ? <span className="chip bg-blue/15 py-1.5 text-blue"><Clock3 size={14} /> Waiting for {approvers.filter((a) => !doc.approvals?.[a.id]).map((a) => a.name.split(" ")[0]).join(" and ") || "approval"}</span>
              : doc.approval_status === "pending" ? null
              : <button onClick={() => { const n = prompt(`Anything ${approvers.filter((a) => a.id !== meId).map((a) => a.name.split(" ")[0]).join(" and ") || "the other approver"} should know? (optional)`) ?? undefined; run(async () => { if (dirty) await save(); const r = await requestApproval(doc.id, n); if (!r.ok) return setErr(r.error); setDoc((x) => ({ ...x, ...r.data })); }); }} className="btn-primary" disabled={busy}><ShieldCheck size={15} /> Ask for approval</button>
          ) : doc.status !== "void" && <button onClick={() => run(async () => setModal("send"))} className="btn-primary" disabled={busy}><Send size={15} /> {doc.sent_at ? "Send again" : "Send"}</button>}
          <div className="relative">
            <button onClick={() => setModal(modal === "more" ? null : "more")} className="btn-ghost px-2.5" aria-label="More actions"><MoreHorizontal size={16} /></button>
            {modal === "more" && (
              <div className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-2xl border border-line bg-panel p-1.5 shadow-2xl" onMouseLeave={() => setModal(null)}>
                <MenuBtn icon={Link2} onClick={() => { navigator.clipboard.writeText(`${siteUrl}/d/${doc.public_token}`); setModal(null); setErr("Client link copied."); }}>Copy client link</MenuBtn>
                <MenuBtn icon={ExternalLink} onClick={() => window.open(`${siteUrl}/d/${doc.public_token}?print=1`, "_blank")}>Download PDF</MenuBtn>
                {doc.kind === "quote" && <MenuBtn icon={FileSignature} onClick={() => run(async () => { const r = await convertDoc(doc.id, "contract"); if (!r.ok) return setErr(r.error); router.push(`/docs/${r.data[0]}`); })}>Make the contract</MenuBtn>}
                {doc.kind !== "invoice" && <MenuBtn icon={Receipt} onClick={() => run(async () => { const r = await convertDoc(doc.id, "invoice", "milestones"); if (!r.ok) return setErr(r.error); router.push(`/docs/${r.data[0]}`); })}>Make invoices from the payment schedule</MenuBtn>}
                {doc.kind !== "invoice" && <MenuBtn icon={Receipt} onClick={() => run(async () => { const r = await convertDoc(doc.id, "invoice", "full"); if (!r.ok) return setErr(r.error); router.push(`/docs/${r.data[0]}`); })}>Make one invoice for the full amount</MenuBtn>}
                <MenuBtn icon={Copy} onClick={() => run(async () => { const r = await duplicateDoc(doc.id); if (!r.ok) return setErr(r.error); router.push(`/docs/${r.data}`); })}>{doc.is_template ? "Use this template" : "Duplicate"}</MenuBtn>
                {isOwner && doc.kind === "quote" && !doc.is_template && <MenuBtn icon={BookmarkPlus} onClick={() => { const n = prompt("Name the template", doc.title); if (n) run(async () => { const r = await saveAsTemplate(doc.id, n); if (!r.ok) return setErr(r.error); setErr("Saved as a template. It's in Prices & templates."); }); }}>Save as a template</MenuBtn>}
                {doc.is_template && <MenuBtn icon={PenLine} onClick={() => { const n = prompt("Template name", doc.template_name ?? doc.title); if (n) run(async () => { const r = await renameTemplate(doc.id, n); if (!r.ok) return setErr(r.error); setDoc((x) => ({ ...x, template_name: n })); }); }}>Rename template</MenuBtn>}
                {doc.is_template && <MenuBtn icon={Trash2} danger onClick={() => confirm("Delete this template? Documents made from it stay as they are.") && run(async () => { const r = await deleteTemplate(doc.id); if (!r.ok) return setErr(r.error); router.push("/docs/settings"); })}>Delete template</MenuBtn>}
                {doc.kind === "quote" && ["sent", "viewed"].includes(doc.status) && <MenuBtn icon={Check} onClick={() => { const n = prompt("Who accepted it? (for example, accepted on a call or by email)"); if (n !== null) run(async () => { const r = await setDocStatus(doc.id, "accepted", n || undefined); if (!r.ok) setErr(r.error); else router.refresh(); }); }}>Mark as accepted</MenuBtn>}
                {doc.kind === "contract" && ["sent", "viewed"].includes(doc.status) && <MenuBtn icon={Check} onClick={() => { const n = prompt("Who signed it? (signed on paper or another tool)"); if (n !== null) run(async () => { const r = await setDocStatus(doc.id, "signed", n || undefined); if (!r.ok) setErr(r.error); else router.refresh(); }); }}>Mark as signed</MenuBtn>}
                {doc.is_template ? null : doc.status === "draft" && !doc.sent_at ? (
                  <MenuBtn icon={Trash2} danger onClick={() => confirm(`Delete draft ${doc.number}?`) && run(async () => { const r = await deleteDraft(doc.id); if (!r.ok) return setErr(r.error); router.push("/docs"); })}>Delete draft</MenuBtn>
                ) : doc.status !== "void" && (
                  <MenuBtn icon={Ban} danger onClick={() => confirm(`Void ${doc.number}? The client link stops working.`) && run(async () => { const r = await setDocStatus(doc.id, "void"); if (!r.ok) setErr(r.error); else router.refresh(); })}>Void</MenuBtn>
                )}
              </div>
            )}
          </div>
        </div>
        {err && <div className="w-full text-sm text-coral" role="alert">{err} <button onClick={() => setErr(null)} className="ml-1 text-zinc-500"><X size={12} className="inline" /></button></div>}
      </div>

      <div className="grid gap-6 px-4 py-6 md:px-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* Editor */}
        <div className={`space-y-5 ${view === "preview" ? "hidden xl:block" : ""}`}>
          {doc.is_template && <div className="rounded-2xl border border-blue/40 bg-blue/5 p-3 text-sm text-zinc-300">This is a template. Set your prices here once; every quote made from it starts with them. Clients never see templates.</div>}
          {!doc.is_template && <ApprovalBar doc={doc} meId={meId} approvers={approvers} requester={requester} busy={busy} onDecide={(approve) => { const n = approve ? undefined : prompt("What should change?") ?? undefined; if (!approve && n === undefined) return; run(async () => { if (dirty) await save(); const r = await decideApproval(doc.id, approve, n); if (!r.ok) return setErr(r.error); setDoc((x) => ({ ...x, ...r.data, approval_note: n ?? x.approval_note })); }); }} />}
          {locked && <div className="rounded-2xl border border-citron/40 bg-citron/5 p-3 text-sm text-zinc-300">This {KIND_LABEL[doc.kind].en.toLowerCase()} is {STATUS_LABEL[doc.status].toLowerCase()}. Changes here don't change what the client agreed to.</div>}

          <div className="card space-y-3 p-4 md:p-5">
            <input value={doc.title} onChange={(e) => set({ title: e.target.value })} dir="auto" className="w-full bg-transparent text-2xl font-semibold outline-none placeholder:text-zinc-600" placeholder="Title the client will see" />
            <div className="grid gap-3 sm:grid-cols-2">
              {!doc.is_template && <><Field label="Client">
                <select value={doc.client_id ?? ""} onChange={(e) => pickClient(e.target.value)} className="input">
                  <option value="">Choose a client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Project">
                <select value={doc.project_id ?? ""} onChange={(e) => set({ project_id: e.target.value || null })} className="input">
                  <option value="">None</option>{projects.filter((p) => !doc.client_id || p.client_id === doc.client_id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </Field></>}
              <Field label="Language">
                <div className="flex rounded-full border border-line p-1">
                  {(["en", "ar"] as const).map((l) => <button key={l} onClick={() => set({ language: l })} className={`flex-1 rounded-full px-3 py-1.5 text-sm ${doc.language === l ? "bg-mineral text-[#20211f]" : "text-zinc-400"}`}>{l === "en" ? "English" : "العربية"}</button>)}
                </div>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date"><input type="date" value={doc.issue_date?.slice(0, 10) ?? ""} onChange={(e) => set({ issue_date: e.target.value })} className="input [color-scheme:dark]" /></Field>
                {doc.kind !== "contract" && <Field label={doc.kind === "invoice" ? "Due" : "Valid until"}><input type="date" value={doc.due_date?.slice(0, 10) ?? ""} onChange={(e) => set({ due_date: e.target.value || null })} className="input [color-scheme:dark]" /></Field>}
              </div>
            </div>
            {client && !client.client.address && doc.kind !== "quote" && <p className="text-xs text-zinc-500">Tip: add the client's legal name and address on <Link className="text-blue underline" href={`/clients/${client.id}`}>their page</Link>, so they print on the {KIND_LABEL[doc.kind].en.toLowerCase()}.</p>}
          </div>

          {doc.kind !== "contract" && <ClaudePanel doc={doc} onUse={(d, mode) => {
            if (mode === "items") set({ items: [...doc.items.filter((x) => x.name || x.price), ...d.items] });
            else set({ title: d.title || doc.title, intro: d.intro, items: d.items, timeline: doc.kind === "quote" ? d.timeline : doc.timeline, milestones: doc.kind === "quote" && d.milestones.length ? d.milestones : doc.milestones, terms: d.terms || doc.terms });
          }} />}

          {doc.kind !== "contract" && (
            <div className="card p-4 md:p-5">
              <Field label={doc.kind === "quote" ? "Opening (what you understood and what this delivers)" : "Note at the top (optional)"}>
                <textarea value={doc.intro ?? ""} onChange={(e) => set({ intro: e.target.value })} rows={3} dir="auto" className="input" placeholder={doc.kind === "quote" ? "You want more direct online orders without paying delivery-app fees. This proposal covers a fast Arabic and English store..." : ""} />
              </Field>
            </div>
          )}

          {doc.kind !== "contract" && (
            <div className="card p-4 md:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-semibold"><span className="dot text-citron" /> Items</h3>
                <select value="" onChange={(e) => { addFromCatalog(e.target.value); e.target.value = ""; }} className="input w-auto rounded-full py-1.5 text-sm" aria-label="Add from the price list">
                  <option value="">Add from price list</option>{catalog.map((c) => <option key={c.id} value={c.id}>{c.name}{c.price != null ? ` · ${c.price} ${c.currency}` : ""}</option>)}
                </select>
              </div>
              <div className="space-y-3">
                {doc.items.map((it, i) => (
                  <div key={i} className={`rounded-2xl border p-3 ${it.optional ? "border-dashed border-blue/40" : "border-line"}`}>
                    <div className="flex gap-2">
                      <input value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} dir="auto" list="catalog-names" className="input flex-1 font-medium" placeholder="What you'll deliver" />
                      <div className="flex shrink-0 flex-col">
                        <button onClick={() => move(i, -1)} className="rounded p-0.5 text-zinc-500 hover:text-mineral" aria-label="Move up"><ChevronUp size={15} /></button>
                        <button onClick={() => move(i, 1)} className="rounded p-0.5 text-zinc-500 hover:text-mineral" aria-label="Move down"><ChevronDown size={15} /></button>
                      </div>
                      <button onClick={() => setItems(doc.items.filter((_, n) => n !== i))} className="rounded-full p-2 text-zinc-500 hover:text-coral" aria-label="Remove item"><Trash2 size={15} /></button>
                    </div>
                    <textarea value={it.description ?? ""} onChange={(e) => setItem(i, { description: e.target.value })} rows={2} dir="auto" className="input mt-2 text-sm" placeholder="What's included: pages, screens, posts a month, revisions" />
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                      <Mini label="Qty"><input type="number" min={0} step="any" value={it.qty} onChange={(e) => setItem(i, { qty: Number(e.target.value) })} className="input" /></Mini>
                      <Mini label="Unit"><input value={it.unit ?? ""} onChange={(e) => setItem(i, { unit: e.target.value })} className="input" placeholder="project" /></Mini>
                      <Mini label={`Price (${doc.currency})${!isOwner ? " · Amir approves" : ""}`}><input type="number" min={0} step="any" value={it.price} onChange={(e) => setItem(i, { price: Number(e.target.value) })} className={`input ${!it.price && !it.optional ? "border-coral/50" : ""}`} /></Mini>
                      <Mini label="Discount %"><input type="number" min={0} max={100} value={it.discount_pct ?? 0} onChange={(e) => setItem(i, { discount_pct: Number(e.target.value) })} className="input" /></Mini>
                      <Mini label="Line total"><div className="flex h-[42px] items-center justify-end px-1 font-medium tabular-nums">{money(lineTotal(it))}</div></Mini>
                    </div>
                    {doc.kind === "quote" && (
                      <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                        <input type="checkbox" checked={!!it.optional} onChange={(e) => setItem(i, { optional: e.target.checked, selected: false })} className="h-4 w-4 accent-[#99c3e8]" />
                        Optional add-on the client can tick when accepting
                      </label>
                    )}
                  </div>
                ))}
                <datalist id="catalog-names">{catalog.map((c) => <option key={c.id} value={ar && c.name_ar ? c.name_ar : c.name} />)}</datalist>
                <button onClick={() => setItems([...doc.items, { name: "", qty: 1, price: 0 }])} className="btn-soft"><Plus size={15} /> Add item</button>
              </div>

              <div className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                <div className="grid grid-cols-3 gap-2 self-start">
                  <Mini label="Currency"><select value={doc.currency} onChange={(e) => set({ currency: e.target.value })} className="input">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Mini>
                  <Mini label="VAT %"><input type="number" min={0} max={100} value={doc.vat_pct} onChange={(e) => set({ vat_pct: Number(e.target.value) })} className="input" /></Mini>
                  <Mini label="Discount"><input type="number" min={0} value={doc.discount} onChange={(e) => set({ discount: Number(e.target.value) })} className="input" /></Mini>
                  <p className="col-span-3 text-[11px] text-zinc-500">VAT follows the client's country: Saudi 15%, Egypt 14%, UAE 5%.</p>
                </div>
                <dl className="space-y-1 text-sm">
                  <Row k="Subtotal" v={money(t.subtotal)} />
                  {t.discount > 0 && <Row k="Discount" v={`− ${money(t.discount)}`} />}
                  {doc.vat_pct > 0 && <Row k={`VAT ${doc.vat_pct}%`} v={money(t.vat)} />}
                  <div className="flex justify-between border-t border-line pt-2 text-lg font-semibold"><dt>Total</dt><dd className="tabular-nums">{money(t.total)}</dd></div>
                  {t.optionalTotal > 0 && <p className="text-xs text-blue">Plus up to {money(t.optionalTotal)} in optional add-ons</p>}
                </dl>
              </div>
            </div>
          )}

          {doc.kind === "quote" && (
            <div className="card p-4 md:p-5">
              <h3 className="mb-3 flex items-center gap-2 font-semibold"><CalendarRange size={16} className="text-citron" /> Timeline</h3>
              <div className="space-y-2">
                {doc.timeline.map((p, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2">
                    <input value={p.phase} onChange={(e) => set({ timeline: doc.timeline.map((x, n) => (n === i ? { ...x, phase: e.target.value } : x)) })} dir="auto" placeholder="Phase" className="input col-span-5" />
                    <input value={p.duration ?? ""} onChange={(e) => set({ timeline: doc.timeline.map((x, n) => (n === i ? { ...x, duration: e.target.value } : x)) })} placeholder="2 weeks" className="input col-span-3" />
                    <input value={p.details ?? ""} onChange={(e) => set({ timeline: doc.timeline.map((x, n) => (n === i ? { ...x, details: e.target.value } : x)) })} dir="auto" placeholder="Details" className="input col-span-3" />
                    <button onClick={() => set({ timeline: doc.timeline.filter((_, n) => n !== i) })} className="col-span-1 text-zinc-500 hover:text-coral" aria-label="Remove phase"><Trash2 size={15} /></button>
                  </div>
                ))}
                <button onClick={() => set({ timeline: [...doc.timeline, { phase: "", duration: "" } as Phase] })} className="btn-soft"><Plus size={15} /> Add phase</button>
              </div>
            </div>
          )}

          {doc.kind === "quote" && (
            <div className="card p-4 md:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-semibold"><CircleDollarSign size={16} className="text-citron" /> Payment schedule</h3>
                <div className="flex flex-wrap gap-1.5">{MILESTONE_PRESETS.map((p) => <button key={p.label} onClick={() => set({ milestones: p.m.map((m) => ({ ...m, label: ar ? MILESTONE_AR[m.label] ?? m.label : m.label })) })} className="chip border border-zinc-700 py-1 text-zinc-400 hover:text-mineral">{p.label}</button>)}</div>
              </div>
              <div className="space-y-2">
                {doc.milestones.map((m, i) => (
                  <div key={i} className="grid grid-cols-12 items-center gap-2">
                    <div className="col-span-3 flex items-center gap-1"><input type="number" min={0} max={100} value={m.pct} onChange={(e) => set({ milestones: doc.milestones.map((x, n) => (n === i ? { ...x, pct: Number(e.target.value) } : x)) })} className="input" /><span className="text-zinc-500">%</span></div>
                    <input value={m.label} onChange={(e) => set({ milestones: doc.milestones.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)) })} dir="auto" placeholder="On signing" className="input col-span-5" />
                    <span className="col-span-3 text-right text-sm tabular-nums text-zinc-400">{money(Math.round(t.total * m.pct) / 100)}</span>
                    <button onClick={() => set({ milestones: doc.milestones.filter((_, n) => n !== i) })} className="col-span-1 text-zinc-500 hover:text-coral" aria-label="Remove payment"><Trash2 size={15} /></button>
                  </div>
                ))}
                <div className="flex items-center justify-between">
                  <button onClick={() => set({ milestones: [...doc.milestones, { label: "", pct: Math.max(0, 100 - msum) } as Milestone] })} className="btn-soft"><Plus size={15} /> Add payment</button>
                  {doc.milestones.length > 0 && <span className={`text-sm ${Math.abs(msum - 100) < 0.01 ? "text-citron" : "text-coral"}`}>{msum}% of 100%</span>}
                </div>
              </div>
            </div>
          )}

          {doc.kind !== "contract" && (
            <div className="card p-4 md:p-5">
              <Field label="Terms (one per line)"><textarea value={doc.terms ?? ""} onChange={(e) => set({ terms: e.target.value })} rows={5} dir="auto" className="input text-sm" /></Field>
              {doc.kind === "invoice" && !company.payment_details && <p className="mt-2 text-xs text-coral">Bank details aren't set yet, so the invoice has no payment instructions. Amir can add them in <Link href="/docs/settings" className="underline">document settings</Link>.</p>}
            </div>
          )}

          {doc.kind === "contract" && (
            <div className="card p-4 md:p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-semibold"><FileSignature size={16} className="text-citron" /> Agreement text</h3>
                {blanks.length > 0 ? <span className="text-xs text-coral">Fill in: {blanks.join(" ")}</span> : <span className="text-xs text-citron">No blanks left</span>}
              </div>
              <p className="mb-2 text-xs text-zinc-500"># for the title, ## for each section, “- ” for lists, **bold**. Anything in double braces is a blank to fill in.</p>
              <textarea value={doc.body ?? ""} onChange={(e) => set({ body: e.target.value })} rows={28} dir={ar ? "rtl" : "ltr"} className="input font-mono text-[13px] leading-6" />
            </div>
          )}

          <div className="grid gap-5 md:grid-cols-2">
            {related.length > 0 && (
              <div className="card p-4">
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Link2 size={15} className="text-citron" /> Related</h3>
                {related.map((r) => <Link key={r.id} href={`/docs/${r.id}`} className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-sm hover:bg-raised"><span className="truncate">{r.number} · {r.title}</span><span className={`chip py-0.5 text-[10px] ${STATUS_TONE[r.status as Doc["status"]]}`}>{STATUS_LABEL[r.status as Doc["status"]]}</span></Link>)}
              </div>
            )}
            <div className="card p-4">
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><History size={15} className="text-citron" /> Activity</h3>
              <ol className="space-y-2 text-sm">
                {doc.view_count > 0 && <li className="text-blue">Opened by the client {doc.view_count} time{doc.view_count > 1 ? "s" : ""}, last {new Date(doc.last_viewed_at!).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</li>}
                {events.map((e, i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-600" /><span><span className="text-zinc-200">{EVENT[e.kind] ?? e.kind}</span>{e.who ? <span className="text-zinc-500"> · {e.who}</span> : null}{e.note ? <span className="block text-xs text-zinc-500" dir="auto">{e.note}</span> : null}<span className="block text-[11px] text-zinc-600">{new Date(e.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></span></li>)}
              </ol>
            </div>
          </div>
        </div>

        {/* Live preview */}
        <div className={`${view === "edit" ? "hidden xl:block" : ""}`}>
          <div className="sticky top-24">
            <div className="mb-2 flex items-center justify-between text-xs text-zinc-500"><span className="flex items-center gap-1.5"><Eye size={13} /> What the client sees</span><span className="flex items-center gap-1"><Languages size={13} /> {ar ? "Arabic, right to left" : "English"}</span></div>
            <div className="max-h-[calc(100dvh-8rem)] overflow-y-auto rounded-xl bg-[#d9dad3] p-3 sm:p-6">
              <DocPaper doc={doc} company={company} client={client?.client ?? null} />
            </div>
          </div>
        </div>
      </div>

      {modal === "send" && <SendDialog doc={doc} total={money(t.total)} onClose={() => setModal(null)} onSent={() => { setModal(null); router.refresh(); }} />}
      {modal === "pay" && <PaymentDialog doc={doc} balance={Math.max(0, t.total - Number(doc.paid_amount || 0))} onClose={() => setModal(null)} onDone={() => { setModal(null); router.refresh(); }} accounts={moneyAccounts} />}
    </div>
  );
}

function ApprovalBar({ doc, meId, approvers, requester, busy, onDecide }: { doc: Doc; meId: string; approvers: { id: string; name: string }[]; requester: string | null; busy: boolean; onDecide: (approve: boolean) => void }) {
  if (doc.status !== "draft" && doc.approval_status !== "pending") return null;
  const st = doc.approval_status ?? "none";
  const given = doc.approvals ?? {};
  const names = approvers.map((a) => a.name.split(" ")[0]);
  const chips = approvers.length > 1 && (
    <div className="mt-2 flex flex-wrap gap-1.5">{approvers.map((a) => <span key={a.id} className={`chip py-0.5 text-[11px] ${given[a.id] ? "bg-citron/15 text-citron" : "bg-raised text-zinc-500"}`}>{given[a.id] ? <Check size={11} /> : <Clock3 size={11} />} {a.name.split(" ")[0]}</span>)}</div>
  );
  if (st === "pending" && approvers.some((a) => a.id === meId) && !given[meId]) return (
    <div className="rounded-2xl border border-blue/50 bg-blue/10 p-3.5 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <ShieldAlert size={18} className="text-blue" />
        <div className="min-w-0 flex-1"><div className="font-medium">{requester ?? "Your partner"} asked you to approve this {KIND_LABEL[doc.kind].en.toLowerCase()}</div>{doc.approval_note && <div className="text-zinc-400" dir="auto">“{doc.approval_note}”</div>}</div>
        <button disabled={busy} onClick={() => onDecide(false)} className="btn-ghost py-1.5 text-sm">Ask for changes</button>
        <button disabled={busy} onClick={() => onDecide(true)} className="btn-primary py-1.5 text-sm"><ShieldCheck size={15} /> Approve</button>
      </div>
      {chips}
    </div>
  );
  const both = names.length > 1 ? `${names.join(" and ")} both` : names[0] ?? "Amir";
  const text = st === "approved" ? `${both} approved this version. It can go to the client. Any edit means approving again.`
    : st === "pending" ? `Waiting for ${approvers.filter((a) => !given[a.id]).map((a) => a.name.split(" ")[0]).join(" and ")} to approve. You'll get a notification.`
    : st === "changes" ? `Changes were asked for${doc.approval_note ? `: “${doc.approval_note}”` : "."} Edit, then ask for approval again.`
    : `${both} approve every quote, invoice and contract before it goes to a client.`;
  return <div className={`rounded-2xl border p-3 text-sm ${st === "approved" ? "border-citron/40 bg-citron/5" : st === "changes" ? "border-coral/40 bg-coral/5" : "border-line"}`}><div className="flex items-start gap-2.5">{st === "approved" ? <ShieldCheck size={17} className="mt-0.5 text-citron" /> : <ShieldAlert size={17} className={`mt-0.5 ${st === "changes" ? "text-coral" : "text-zinc-500"}`} />}<span className="text-zinc-300" dir="auto">{text}</span></div>{st !== "none" && chips}</div>;
}

const EVENT: Record<string, string> = {
  created: "Created", sent: "Sent", viewed: "Opened", accepted: "Accepted by the client", signed: "Signed by the client", declined: "Declined by the client",
  changes_requested: "Client asked for changes", payment: "Payment recorded", void: "Voided", ai_draft: "Drafted with Claude", converted: "Converted",
  approval_requested: "Approval requested", approved: "Approved", approval_changes: "Changes asked for", approval_reset: "Edited after approval",
  marked_accepted: "Marked as accepted", marked_signed: "Marked as signed", marked_sent: "Marked as sent", marked_draft: "Back to draft", marked_declined: "Marked as declined",
};

function ClaudePanel({ doc, onUse }: { doc: Doc; onUse: (d: { title: string; intro: string; items: DocItem[]; timeline: Phase[]; milestones: Milestone[]; terms: string }, mode: "all" | "items") => void }) {
  const [open, setOpen] = useState(!doc.items.some((i) => i.name));
  const [ask, setAsk] = useState("");
  const [out, setOut] = useState<null | Awaited<ReturnType<typeof aiDraftDoc>>>(null);
  const [p, start] = useTransition();
  const draft = out?.ok ? out.data : null;
  const dt = useMemo(() => (draft ? totals({ items: draft.items, discount: 0, vat_pct: doc.vat_pct }) : null), [draft, doc.vat_pct]);
  return (
    <div className="card border-blue/30 p-4 md:p-5">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-2 text-left">
        <span className="flex items-center gap-2 font-semibold"><PenLine size={16} className="text-blue" /> Draft it with Claude</span>
        <span className="text-xs text-zinc-500">{open ? "Hide" : "Describe the job, get a full draft"}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <textarea value={ask} onChange={(e) => setAsk(e.target.value)} rows={4} dir="auto" className="input text-sm"
            placeholder="Arabic and English website for their 3 restaurant branches with online ordering. Budget about 45,000 SAR. They want it live before Ramadan. Add social media for 3 months as an option." />
          <div className="flex flex-wrap items-center gap-2">
            <button disabled={p || ask.trim().length < 10} onClick={() => start(async () => setOut(await aiDraftDoc(doc.id, ask)))} className="btn-soft">{p ? <><Loader2 size={15} className="animate-spin" /> Drafting, about 20 seconds</> : <><PenLine size={15} /> Draft</>}</button>
            <span className="text-xs text-zinc-500">Uses your price list, the client's research and notes. Nothing changes until you choose.</span>
          </div>
          {out && !out.ok && <p className="text-sm text-coral">{out.error}</p>}
          {draft && (
            <div className="rounded-2xl border border-line bg-ink/60 p-4">
              <div className="mb-1 font-medium" dir="auto">{draft.title}</div>
              <p className="mb-3 text-sm text-zinc-400" dir="auto">{draft.intro}</p>
              <ul className="mb-3 space-y-1 text-sm">{draft.items.map((i, n) => <li key={n} className="flex justify-between gap-3" dir="auto"><span>{i.optional ? <span className="text-blue">Optional · </span> : null}{i.name}</span><span className="tabular-nums text-zinc-400">{fmtMoney(lineTotal(i), doc.currency)}</span></li>)}</ul>
              {dt && <div className="mb-3 text-sm">Total with VAT: <span className="font-semibold">{fmtMoney(dt.total, doc.currency)}</span></div>}
              {draft.questions.length > 0 && <div className="mb-3 rounded-xl bg-coral/10 p-3 text-sm text-coral"><div className="mb-1 font-medium">Check before sending</div><ul className="list-disc space-y-0.5 ps-4">{draft.questions.map((q, i) => <li key={i} dir="auto">{q}</li>)}</ul></div>}
              <div className="flex flex-wrap gap-2">
                <button onClick={() => { onUse(draft, "all"); setOut(null); setOpen(false); }} className="btn-primary"><Check size={15} /> Use this draft</button>
                <button onClick={() => { onUse(draft, "items"); setOut(null); }} className="btn-ghost"><ListPlus size={15} /> Add the items only</button>
                <button onClick={() => setOut(null)} className="btn-ghost">Discard</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SendDialog({ doc, total, onClose, onSent }: { doc: Doc; total: string; onClose: () => void; onSent: () => void }) {
  const [data, setData] = useState<null | { to: { name: string; email: string; primary: boolean }[]; link: string; from: string }>(null);
  const [to, setTo] = useState<string[]>([]);
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [p, start] = useTransition();
  useEffect(() => { prepareSend(doc.id).then((r) => { if (!r.ok) return setErr(r.error); setData(r.data); setTo(r.data.to.filter((x) => x.primary).map((x) => x.email).slice(0, 1).concat(r.data.to.length === 1 ? [r.data.to[0].email] : []).filter((v, i, a) => a.indexOf(v) === i)); setSubject(r.data.subject); setBody(r.data.body); }); }, [doc.id]);
  return (
    <Dialog title={`Send ${doc.number}`} onClose={onClose}>
      {!data && !err && <p className="flex items-center gap-2 text-sm text-zinc-400"><Loader2 size={15} className="animate-spin" /> Getting it ready</p>}
      {err && <p className="text-sm text-coral">{err}</p>}
      {data && (
        <div className="space-y-3">
          <div>
            <div className="label mb-1.5">To</div>
            {data.to.length === 0 ? <p className="text-sm text-coral">This client has no contact with an email yet. Add one on the client's page.</p> : (
              <div className="flex flex-wrap gap-1.5">{data.to.map((c) => <button key={c.email} onClick={() => setTo((x) => (x.includes(c.email) ? x.filter((y) => y !== c.email) : [...x, c.email]))} className={`chip py-1.5 ${to.includes(c.email) ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>{to.includes(c.email) && <Check size={12} />}{c.name} · {c.email}</button>)}</div>
            )}
          </div>
          <Field label="Cc (optional)"><input value={cc} onChange={(e) => setCc(e.target.value)} className="input" placeholder="name@company.com" /></Field>
          <Field label="Subject"><input value={subject} onChange={(e) => setSubject(e.target.value)} dir="auto" className="input" /></Field>
          <Field label="Message"><textarea value={body} onChange={(e) => setBody(e.target.value)} rows={9} dir="auto" className="input text-sm" /></Field>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <button disabled={p} onClick={() => start(async () => { const r = await aiCoverEmail(doc.id); if (!r.ok) return setErr(r.error); setSubject(r.data.subject); setBody(r.data.body); })} className="btn-ghost py-1.5 text-xs"><PenLine size={13} /> Rewrite with Claude</button>
            <span>A button linking to the {KIND_LABEL[doc.kind].en.toLowerCase()} goes under your message. It's sent from {data.from}.</span>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
            <button onClick={onClose} className="btn-ghost">Cancel</button>
            <button disabled={p || !to.length} onClick={() => start(async () => { const r = await sendDoc(doc.id, { to, cc, subject, body }); if (!r.ok) return setErr(r.error); onSent(); })} className="btn-primary">
              {p ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Send to {to.length || "nobody yet"}{doc.kind !== "contract" ? ` · ${total}` : ""}
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function PaymentDialog({ doc, balance, onClose, onDone, accounts }: { doc: Doc; balance: number; onClose: () => void; onDone: () => void; accounts: { id: string; name: string; currency: string | null }[] }) {
  const fit = accounts.filter((a) => !a.currency || a.currency === doc.currency).sort((x, y) => Number(/bank/i.test(y.name)) - Number(/bank/i.test(x.name)));
  const [acct, setAcct] = useState(fit[0]?.id ?? "");
  const [amount, setAmount] = useState(String(balance));
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState("Bank transfer");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [p, start] = useTransition();
  return (
    <Dialog title={`Payment for ${doc.number}`} onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`Amount (${doc.currency})`}><input type="number" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className="input" /></Field>
        <Field label="Received on"><input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className="input [color-scheme:dark]" /></Field>
        <Field label="How"><select value={method} onChange={(e) => setMethod(e.target.value)} className="input">{["Bank transfer", "Cash", "Card", "InstaPay", "Cheque", "Other"].map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Note"><input value={note} onChange={(e) => setNote(e.target.value)} className="input" placeholder="Reference number" /></Field>
        {fit.length > 0 && <Field label="Into account"><select value={acct} onChange={(e) => setAcct(e.target.value)} className="input">{fit.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>}
      </div>
      <p className="mt-2 text-xs text-zinc-500">The books update by themselves: the client's balance goes down and the account goes up.</p>
      {err && <p className="mt-2 text-sm text-coral">{err}</p>}
      <div className="mt-4 flex justify-end gap-2"><button onClick={onClose} className="btn-ghost">Cancel</button><button disabled={p} onClick={() => start(async () => { const r = await recordPayment(doc.id, { amount: Number(amount), paid_on: paidOn, method, note, account_id: acct || null }); if (!r.ok) return setErr(r.error); onDone(); })} className="btn-primary"><Check size={15} /> Record payment</button></div>
    </Dialog>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-black/60 sm:place-items-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="max-h-[92dvh] w-full overflow-y-auto rounded-t-[24px] border border-line bg-panel p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] sm:max-w-xl sm:rounded-[24px]">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold">{title}</h2><button onClick={onClose} className="rounded-full p-1.5 text-zinc-400 hover:bg-raised" aria-label="Close"><X size={18} /></button></div>
        {children}
      </div>
    </div>
  );
}
const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="block"><span className="label mb-1.5 block">{label}</span>{children}</label>;
const Mini = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="block"><span className="mb-1 block text-[10px] uppercase tracking-wide text-zinc-500">{label}</span>{children}</label>;
const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between text-zinc-300"><dt>{k}</dt><dd className="tabular-nums">{v}</dd></div>;
function MenuBtn({ icon: I, onClick, children, danger }: { icon: React.ComponentType<{ size?: number }>; onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return <button onClick={onClick} className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-raised ${danger ? "text-coral" : "text-zinc-200"}`}><I size={15} />{children}</button>;
}
