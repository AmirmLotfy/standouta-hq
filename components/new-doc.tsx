"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, FileText, Receipt, FileSignature, Loader2, Search, Check } from "lucide-react";
import { createDoc } from "@/app/biz-actions";
import { Dialog } from "@/components/doc-editor";
import type { DocKind } from "@/lib/docs";
import type { TemplateOpt } from "@/lib/biz";

const KINDS: { k: DocKind; label: string; hint: string; icon: typeof FileText }[] = [
  { k: "quote", label: "Quote", hint: "Prices, timeline and payment plan. The client accepts online.", icon: FileText },
  { k: "invoice", label: "Invoice", hint: "VAT and payment details. Best made from an accepted quote.", icon: Receipt },
  { k: "contract", label: "Contract", hint: "From your templates. The client signs online.", icon: FileSignature },
];

export function NewDoc({ clients, prospects, defaultClient, defaultProspect, defaultKind, label = "New document", className = "btn-primary", templates, contractTemplates, language }: {
  clients: { id: string; name: string }[]; prospects?: { id: string; company: string }[]; defaultClient?: string; defaultProspect?: string; defaultKind?: DocKind; label?: string; className?: string;
  templates: TemplateOpt[]; contractTemplates: { id: string; name: string; language: "en" | "ar"; is_default: boolean }[]; language?: "en" | "ar";
}) {
  const r = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<DocKind>(defaultKind ?? "quote");
  const [who, setWho] = useState(defaultClient ? `c:${defaultClient}` : defaultProspect ? `p:${defaultProspect}` : "");
  const [find, setFind] = useState("");
  const [lang, setLang] = useState<"en" | "ar">(language ?? "en");
  const [tpl, setTpl] = useState<string>("");
  const [ctpl, setCtpl] = useState<string>("");
  const [err, setErr] = useState<string | null>(null);
  const [p, start] = useTransition();
  const people = useMemo(() => {
    const n = find.trim().toLowerCase();
    const cl = clients.filter((c) => !n || c.name.toLowerCase().includes(n)).map((c) => ({ v: `c:${c.id}`, label: c.name, sub: "Client" }));
    const pr = (prospects ?? []).filter((x) => !n || x.company.toLowerCase().includes(n)).map((x) => ({ v: `p:${x.id}`, label: x.company, sub: "Prospect, becomes a client" }));
    return [...cl, ...pr].slice(0, 30);
  }, [find, clients, prospects]);
  const tpls = templates.filter((t) => t.language === lang);
  const ctpls = contractTemplates.filter((t) => t.language === lang);
  const go = () => start(async () => {
    const [t, id] = who.split(":");
    const res = await createDoc({ kind, client_id: t === "c" ? id : null, prospect_id: t === "p" ? id : null, template_id: kind === "quote" && tpl ? tpl : null, contract_template_id: kind === "contract" && ctpl ? ctpl : null });
    if (!res.ok) return setErr(res.error);
    r.push(`/docs/${res.data}`);
  });
  const chosen = people.find((x) => x.v === who) ?? (who ? { v: who, label: clients.find((c) => `c:${c.id}` === who)?.name ?? "", sub: "Client" } : null);

  return (
    <>
      <button onClick={() => setOpen(true)} className={className}><Plus size={16} /> {label}</button>
      {open && (
        <Dialog title="New document" onClose={() => setOpen(false)}>
          <div className="grid gap-2 sm:grid-cols-3">
            {KINDS.map(({ k, label, hint, icon: I }) => (
              <button key={k} onClick={() => setKind(k)} className={`rounded-2xl border p-3 text-left transition ${kind === k ? "border-citron bg-citron/5" : "border-line hover:border-zinc-500"}`}>
                <I size={18} className={kind === k ? "text-citron" : "text-zinc-400"} />
                <div className="mt-2 font-medium">{label}</div>
                <div className="mt-1 text-xs leading-5 text-zinc-500">{hint}</div>
              </button>
            ))}
          </div>

          {!defaultClient && !defaultProspect && (
            <div className="mt-4">
              <span className="label mb-1.5 block">For</span>
              {chosen && who ? (
                <div className="flex items-center justify-between rounded-2xl border border-line px-3 py-2.5"><span dir="auto">{chosen.label} <span className="text-xs text-zinc-500">· {chosen.sub}</span></span><button onClick={() => setWho("")} className="text-xs text-zinc-400 hover:text-mineral">Change</button></div>
              ) : (
                <>
                  <label className="relative block"><Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" /><input autoFocus value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a client, or a prospect you've talked to" className="input pl-10" /></label>
                  <div className="mt-2 max-h-48 overflow-y-auto rounded-2xl border border-line">
                    {people.length === 0 ? <p className="px-3 py-3 text-sm text-zinc-500">Nobody matches. Only clients and prospects who replied, met you or got a proposal show here.</p> :
                      people.map((x) => <button key={x.v} onClick={() => setWho(x.v)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-raised"><span dir="auto">{x.label}</span><span className="text-xs text-zinc-500">{x.sub}</span></button>)}
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">You can also leave it and choose later.</p>
                </>
              )}
            </div>
          )}

          {kind !== "invoice" && (
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="label">Start from</span>
                <div className="flex rounded-full border border-line p-0.5 text-xs">{(["en", "ar"] as const).map((l) => <button key={l} onClick={() => { setLang(l); setTpl(""); setCtpl(""); }} className={`rounded-full px-2.5 py-1 ${lang === l ? "bg-mineral text-[#20211f]" : "text-zinc-400"}`}>{l === "en" ? "English" : "العربية"}</button>)}</div>
              </div>
              {kind === "quote" ? (
                <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
                  <TplCard on={!tpl} onClick={() => setTpl("")} title="Blank quote" sub="Start empty, or describe the job and let Claude draft it." />
                  {tpls.map((t) => <TplCard key={t.id} on={tpl === t.id} onClick={() => setTpl(t.id)} title={t.name} sub={`${t.items} items${t.priced ? " · priced" : " · prices to add"}`} warn={!t.priced} />)}
                </div>
              ) : (
                <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
                  {ctpls.map((t) => <TplCard key={t.id} on={ctpl ? ctpl === t.id : t.is_default} onClick={() => setCtpl(t.id)} title={t.name} sub={t.is_default ? "Default" : "Template"} />)}
                </div>
              )}
              {kind === "contract" && <p className="mt-2 text-xs text-zinc-500">Tip: for a project you've quoted, open the accepted quote and choose “Make the contract”, so scope, total and payments fill in by themselves.</p>}
            </div>
          )}

          {err && <p className="mt-2 text-sm text-coral">{err}</p>}
          <div className="mt-5 flex justify-end gap-2"><button onClick={() => setOpen(false)} className="btn-ghost">Cancel</button><button disabled={p} onClick={go} className="btn-primary">{p ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Create {kind}</button></div>
        </Dialog>
      )}
    </>
  );
}

function TplCard({ on, onClick, title, sub, warn }: { on: boolean; onClick: () => void; title: string; sub: string; warn?: boolean }) {
  return (
    <button onClick={onClick} className={`flex items-start gap-2 rounded-2xl border p-3 text-left transition ${on ? "border-citron bg-citron/5" : "border-line hover:border-zinc-500"}`}>
      <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${on ? "border-citron bg-citron text-[#20211f]" : "border-zinc-600"}`}>{on && <Check size={11} />}</span>
      <span className="min-w-0"><span className="block text-sm font-medium" dir="auto">{title}</span><span className={`block text-xs ${warn ? "text-coral/80" : "text-zinc-500"}`}>{sub}</span></span>
    </button>
  );
}
