"use client";
import { useState, useTransition } from "react";
import { Check, Plus, Loader2 } from "lucide-react";
import { saveCompany, saveCatalogItem, saveContractTemplate } from "@/app/biz-actions";
import { CURRENCIES, type Company } from "@/lib/docs";

const Saved = ({ msg }: { msg: string | null }) => (msg ? <span className={`text-sm ${msg.startsWith("✓") ? "text-citron" : "text-coral"}`}>{msg}</span> : null);
const useSaver = () => {
  const [msg, setMsg] = useState<string | null>(null);
  const [p, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => { const r = await fn(); setMsg(r.ok ? "✓ Saved" : (r as { error: string }).error); if (r.ok) setTimeout(() => setMsg(null), 2000); });
  return { msg, p, run };
};

export function CompanyForm({ initial, owner }: { initial: Company; owner: boolean }) {
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(Object.entries(initial).map(([k, x]) => [k, String(x ?? "")])));
  const { msg, p, run } = useSaver();
  const f = (k: string, label: string, opts: { area?: boolean; dir?: "rtl"; ph?: string; rows?: number } = {}) => (
    <label className="block"><span className="label mb-1.5 block">{label}</span>
      {opts.area ? <textarea value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} rows={opts.rows ?? 4} dir={opts.dir} placeholder={opts.ph} disabled={!owner} className="input text-sm" />
        : <input value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} dir={opts.dir} placeholder={opts.ph} disabled={!owner} className="input" />}
    </label>
  );
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        {f("brand", "Brand")}{f("legal_name", "Legal name (English)")}{f("legal_name_ar", "Legal name (Arabic)", { dir: "rtl" })}
        {f("website", "Website")}{f("email", "Email on documents")}{f("phone", "Phone")}
        {f("country", "Country")}{f("tax_number", "Tax registration number")}{f("cr_number", "Commercial registration")}
      </div>
      {f("address", "Address")}
      {f("payment_details", "How clients pay (printed on invoices)", { area: true, ph: "Bank name, account name, IBAN, SWIFT. Or an InstaPay handle.", rows: 4 })}
      <div className="grid gap-3 md:grid-cols-2">
        {f("quote_valid_days", "Quotes are valid for (days)")}{f("invoice_due_days", "Invoices are due after (days)")}
        {f("default_terms", "Default terms (English, one per line)", { area: true, rows: 5 })}{f("default_terms_ar", "Default terms (Arabic)", { area: true, dir: "rtl", rows: 5 })}
      </div>
      {owner ? <div className="flex items-center gap-3"><button disabled={p} onClick={() => run(() => saveCompany(v))} className="btn-primary">{p ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save company details</button><Saved msg={msg} /></div>
        : <p className="text-sm text-zinc-500">Only Amir can change these.</p>}
    </div>
  );
}

type Item = { id?: string; name: string; name_ar: string | null; description: string | null; description_ar: string | null; unit: string; price: number | null; currency: string; active: boolean };
export function CatalogEditor({ initial }: { initial: Item[] }) {
  const [items, setItems] = useState<Item[]>(initial);
  return (
    <div className="space-y-2">
      <div className="hidden grid-cols-12 gap-2 px-1 text-[10px] uppercase tracking-wide text-zinc-500 md:grid"><span className="col-span-3">Service</span><span className="col-span-3">Arabic name</span><span className="col-span-2">Unit</span><span className="col-span-2">Price</span><span className="col-span-2" /></div>
      {items.map((it, i) => <CatalogRow key={it.id ?? `new-${i}`} item={it} onSaved={(x) => setItems(items.map((y, n) => (n === i ? x : y)))} />)}
      <button onClick={() => setItems([...items, { name: "", name_ar: null, description: null, description_ar: null, unit: "project", price: null, currency: "SAR", active: true }])} className="btn-soft"><Plus size={15} /> Add a service</button>
    </div>
  );
}
function CatalogRow({ item, onSaved }: { item: Item; onSaved: (i: Item) => void }) {
  const [v, setV] = useState(item);
  const { msg, p, run } = useSaver();
  const changed = JSON.stringify(v) !== JSON.stringify(item);
  return (
    <div className={`rounded-2xl border border-line p-2.5 ${v.active ? "" : "opacity-50"}`}>
      <div className="grid grid-cols-12 gap-2">
        <input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="Service name" className="input col-span-12 md:col-span-3" />
        <input value={v.name_ar ?? ""} onChange={(e) => setV({ ...v, name_ar: e.target.value })} dir="rtl" placeholder="الاسم بالعربية" className="input col-span-12 md:col-span-3" />
        <select value={v.unit} onChange={(e) => setV({ ...v, unit: e.target.value })} className="input col-span-4 md:col-span-2">{["project", "month", "page", "screen", "post", "hour", "day"].map((u) => <option key={u}>{u}</option>)}</select>
        <div className="col-span-8 flex gap-1 md:col-span-2"><input type="number" min={0} value={v.price ?? ""} onChange={(e) => setV({ ...v, price: e.target.value === "" ? null : Number(e.target.value) })} placeholder="Not set" className="input" /><select value={v.currency} onChange={(e) => setV({ ...v, currency: e.target.value })} className="input w-24">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div className="col-span-12 flex items-center justify-end gap-2 md:col-span-2">
          <label className="flex items-center gap-1.5 text-xs text-zinc-400"><input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} className="accent-[#e5f06a]" /> In use</label>
          {changed && <button disabled={p || !v.name} onClick={() => run(async () => { const r = await saveCatalogItem({ ...v, name_ar: v.name_ar ?? undefined, description: v.description ?? undefined, description_ar: v.description_ar ?? undefined }); if (r.ok) onSaved({ ...v, id: r.data }); return r; })} className="btn-soft py-1.5 text-sm">Save</button>}
        </div>
      </div>
      <textarea value={v.description ?? ""} onChange={(e) => setV({ ...v, description: e.target.value })} rows={1} placeholder="What's usually included (Claude uses this when drafting)" className="input mt-2 text-sm" />
      <Saved msg={msg} />
    </div>
  );
}

type Tpl = { id?: string; name: string; language: "en" | "ar"; body: string; is_default: boolean };
export function TemplateEditor({ initial }: { initial: Tpl[] }) {
  const [list, setList] = useState<Tpl[]>(initial);
  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-500">Blanks filled in automatically: {"{{client_name}} {{client_address}} {{date}} {{scope}} {{total}} {{payment_terms}} {{duration}}"}. Add your own, like {"{{client_rep}}"}, and HQ will remind whoever sends it to fill them in.</p>
      {list.map((t, i) => <TemplateRow key={t.id ?? `n${i}`} t={t} onSaved={(x) => setList(list.map((y, n) => (n === i ? x : y)))} />)}
      <button onClick={() => setList([...list, { name: "", language: "en", body: "# Title\n\n## 1. The parties\n", is_default: false }])} className="btn-soft"><Plus size={15} /> Add a template</button>
    </div>
  );
}
function TemplateRow({ t, onSaved }: { t: Tpl; onSaved: (t: Tpl) => void }) {
  const [v, setV] = useState(t);
  const [open, setOpen] = useState(!t.id);
  const { msg, p, run } = useSaver();
  return (
    <div className="rounded-2xl border border-line p-3">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between text-left text-sm"><span className="font-medium" dir="auto">{v.name || "New template"} <span className="text-zinc-500">· {v.language === "ar" ? "Arabic" : "English"}{v.is_default ? " · default" : ""}</span></span><span className="text-xs text-zinc-500">{open ? "Close" : "Edit"}</span></button>
      {open && (
        <div className="mt-3 space-y-2">
          <div className="grid gap-2 md:grid-cols-3">
            <input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} dir="auto" placeholder="Template name" className="input" />
            <select value={v.language} onChange={(e) => setV({ ...v, language: e.target.value as "en" | "ar" })} className="input"><option value="en">English</option><option value="ar">Arabic</option></select>
            <label className="flex items-center gap-2 text-sm text-zinc-300"><input type="checkbox" checked={v.is_default} onChange={(e) => setV({ ...v, is_default: e.target.checked })} className="accent-[#e5f06a]" /> Default for this language</label>
          </div>
          <textarea value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} rows={18} dir={v.language === "ar" ? "rtl" : "ltr"} className="input font-mono text-[13px] leading-6" />
          <div className="flex items-center gap-3"><button disabled={p} onClick={() => run(async () => { const r = await saveContractTemplate(v); if (r.ok) onSaved({ ...v, id: r.data }); return r; })} className="btn-soft">Save template</button><Saved msg={msg} /></div>
        </div>
      )}
    </div>
  );
}

export function TemplateGallery({ templates, owner }: { templates: { id: string; name: string; language: "en" | "ar"; items: number; priced: boolean; service: string | null }[]; owner: boolean }) {
  const [p, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const go = (lang: "en" | "ar") => start(async () => { const { newTemplate } = await import("@/app/biz-actions"); const r = await newTemplate(lang); if (!r.ok) return setErr(r.error); window.location.href = `/docs/${r.data}`; });
  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-500">Ready-made quotes for each service. {owner ? "Open one to set your prices once; every quote made from it starts with them." : "Only Amir edits these, because they carry his prices."} Lines still at 0 are marked.</p>
      {(["en", "ar"] as const).map((lang) => (
        <div key={lang}>
          <div className="label mb-2">{lang === "en" ? "English" : "Arabic"}</div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {templates.filter((t) => t.language === lang).map((t) => (
              <a key={t.id} href={owner ? `/docs/${t.id}` : undefined} className={`rounded-2xl border border-line p-3 transition ${owner ? "hover:border-zinc-500" : "cursor-default"}`}>
                <div className="text-sm font-medium" dir="auto">{t.name}</div>
                <div className={`mt-1 text-xs ${t.priced ? "text-citron" : "text-coral/80"}`}>{t.items} items · {t.priced ? "priced" : "prices to add"}</div>
              </a>
            ))}
          </div>
        </div>
      ))}
      {owner && <div className="flex gap-2"><button disabled={p} onClick={() => go("en")} className="btn-soft"><Plus size={15} /> New English template</button><button disabled={p} onClick={() => go("ar")} className="btn-soft"><Plus size={15} /> New Arabic template</button></div>}
      {err && <p className="text-sm text-coral">{err}</p>}
    </div>
  );
}
