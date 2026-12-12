import Link from "next/link";
import { Plus, Printer } from "lucide-react";
import { getMe, isLead } from "@/lib/me";
import { q } from "@/lib/db";
import { createContract, saveTemplate } from "@/app/actions";
import { PageHead, Section, Empty } from "@/components/ui";
import { DocStatus } from "@/components/doc-status";
import { money, day } from "@/lib/format";
import { totals, type QuoteItem } from "@/lib/quote";

export const dynamic = "force-dynamic";

export default async function Docs() {
  const me = await getMe();
  const [quotes, contracts, templates, prospects] = await Promise.all([
    q("select qq.*, p.company from quotes qq left join prospects p on p.id = qq.prospect_id order by qq.created_at desc limit 50"),
    q("select c.*, p.company from contracts c left join prospects p on p.id = c.prospect_id order by c.created_at desc limit 50"),
    q("select * from contract_templates order by name"),
    q("select id, company from prospects where stage in ('replied','meeting','proposal','won') order by company"),
  ]);
  return (
    <div className="space-y-5">
      <PageHead title="Quotes & contracts" sub="Contracts are issued by Frameless, the company behind Standouta." actions={<Link href="/docs/quote/new" className="btn-primary"><Plus size={16} /> New quote</Link>} />
      <Section title="Quotes">
        {quotes.length === 0 ? <Empty>No quotes yet.</Empty> : (
          <div className="divide-y divide-line">
            {quotes.map((x) => {
              const t = totals(x.items as QuoteItem[], x.discount, x.vat_pct);
              return (
                <div key={x.id} className="flex flex-wrap items-center gap-3 py-3">
                  <Link href={`/docs/quote/${x.id}`} className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{x.title}</div><div className="text-[11px] text-zinc-500">{x.number} · {x.company ?? "No client"} · {day(x.created_at)}</div></Link>
                  <span className="text-sm tabular-nums">{money(t.total, x.currency)}</span>
                  <DocStatus table="quotes" id={x.id} status={x.status} options={["draft", "sent", "accepted", "rejected"]} />
                  <a href={`/print/quote/${x.id}`} target="_blank" className="btn-ghost px-2.5" aria-label="Print or save as PDF"><Printer size={15} /></a>
                </div>
              );
            })}
          </div>
        )}
      </Section>
      <Section title="Contracts">
        <details className="mb-3"><summary className="cursor-pointer text-sm text-brand">New contract from a template</summary>
          <form action={createContract} className="mt-3 grid gap-2 md:grid-cols-3">
            <select name="template_id" className="input" required>{templates.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.language})</option>)}</select>
            <select name="prospect_id" className="input"><option value="">Client</option>{prospects.map((p) => <option key={p.id} value={p.id}>{p.company}</option>)}</select>
            <select name="quote_id" className="input"><option value="">Use a quote for scope and price</option>{quotes.map((x) => <option key={x.id} value={x.id}>{x.number} · {x.title}</option>)}</select>
            <input name="client_legal_name" placeholder="Client legal name" className="input" />
            <input name="client_rep" placeholder="Client signatory and title" className="input" />
            <input name="client_address" placeholder="Client address / CR number" className="input" />
            <input name="start_date" placeholder="Start date" className="input" />
            <input name="duration" placeholder="Duration, e.g. 8 weeks" className="input" />
            <input name="payment_terms" placeholder="Payment terms" defaultValue="50% on signing, 50% on delivery" className="input" />
            <button className="btn-primary md:col-span-3">Create contract</button>
          </form>
        </details>
        {contracts.length === 0 ? <Empty>No contracts yet.</Empty> : (
          <div className="divide-y divide-line">
            {contracts.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                <Link href={`/docs/contract/${c.id}`} className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{c.title}</div><div className="text-[11px] text-zinc-500">{c.number} · {c.company ?? "No client"} · {day(c.created_at)}</div></Link>
                <DocStatus table="contracts" id={c.id} status={c.status} options={["draft", "sent", "signed", "cancelled"]} />
                <a href={`/print/contract/${c.id}`} target="_blank" className="btn-ghost px-2.5" aria-label="Print or save as PDF"><Printer size={15} /></a>
              </div>
            ))}
          </div>
        )}
      </Section>
      {isLead(me.role) && (
        <Section title="Contract templates">
          <p className="muted mb-3">Placeholders: {"{{client_name}} {{client_rep}} {{client_address}} {{date}} {{scope}} {{total}} {{start_date}} {{duration}} {{payment_terms}}"}</p>
          {templates.map((t) => (
            <details key={t.id} className="mb-2 rounded-xl border border-line p-3"><summary className="cursor-pointer text-sm">{t.name} <span className="text-zinc-500">({t.language})</span></summary>
              <form action={saveTemplate} className="mt-2 space-y-2"><input type="hidden" name="id" value={t.id} /><input name="name" defaultValue={t.name} className="input" />
                <select name="language" defaultValue={t.language} className="input"><option value="en">English</option><option value="ar">Arabic</option></select>
                <textarea name="body" defaultValue={t.body} rows={14} dir={t.language === "ar" ? "rtl" : "ltr"} className="input font-mono text-xs" /><button className="btn-soft">Save template</button></form>
            </details>
          ))}
          <details className="rounded-xl border border-dashed border-line p-3"><summary className="cursor-pointer text-sm text-brand">Add a template</summary>
            <form action={saveTemplate} className="mt-2 space-y-2"><input name="name" placeholder="Template name" className="input" required /><select name="language" className="input"><option value="en">English</option><option value="ar">Arabic</option></select><textarea name="body" rows={10} className="input font-mono text-xs" required /><button className="btn-soft">Add</button></form>
          </details>
        </Section>
      )}
    </div>
  );
}
