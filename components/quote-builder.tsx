"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Printer } from "lucide-react";
import { saveQuote } from "@/app/actions";
import { totals, type QuoteItem } from "@/lib/quote";
import { SERVICES } from "@/lib/types";

type Q = { id?: string; prospect_id: string | null; title: string; currency: string; items: QuoteItem[]; discount: number; vat_pct: number; notes?: string; language: string; valid_until?: string | null };

export function QuoteBuilder({ initial, prospects }: { initial: Q; prospects: { id: string; company: string }[] }) {
  const r = useRouter();
  const [qt, setQ] = useState<Q>(initial);
  const [p, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const t = totals(qt.items, qt.discount, qt.vat_pct);
  const set = (patch: Partial<Q>) => setQ({ ...qt, ...patch });
  const setItem = (i: number, patch: Partial<QuoteItem>) => set({ items: qt.items.map((x, n) => (n === i ? { ...x, ...patch } : x)) });
  const fmt = (n: number) => `${n.toLocaleString("en", { maximumFractionDigits: 2 })} ${qt.currency}`;
  const save = () => start(async () => { const res = await saveQuote(qt); if (!res.ok) return setMsg(res.error); setMsg("Saved"); if (!qt.id) r.replace(`/docs/quote/${res.data}`); else setTimeout(() => setMsg(null), 1500); });

  return (
    <div className="space-y-4">
      <div className="card grid gap-3 p-4 md:grid-cols-4">
        <div className="md:col-span-2"><label className="label">Title</label><input value={qt.title} onChange={(e) => set({ title: e.target.value })} className="input" placeholder="Website and brand refresh" /></div>
        <div><label className="label">Client</label><select value={qt.prospect_id ?? ""} onChange={(e) => set({ prospect_id: e.target.value || null })} className="input"><option value="">Choose</option>{prospects.map((x) => <option key={x.id} value={x.id}>{x.company}</option>)}</select></div>
        <div className="grid grid-cols-2 gap-2"><div><label className="label">Currency</label><select value={qt.currency} onChange={(e) => set({ currency: e.target.value, vat_pct: e.target.value === "EGP" ? 14 : e.target.value === "SAR" ? 15 : 0 })} className="input"><option>SAR</option><option>EGP</option><option>USD</option></select></div>
          <div><label className="label">Language</label><select value={qt.language} onChange={(e) => set({ language: e.target.value })} className="input"><option value="en">English</option><option value="ar">Arabic</option></select></div></div>
      </div>
      <div className="card p-4">
        <div className="hidden grid-cols-12 gap-2 px-1 pb-2 text-[11px] uppercase tracking-wide text-zinc-500 md:grid"><span className="col-span-5">Item</span><span className="col-span-3">Details</span><span className="col-span-1">Qty</span><span className="col-span-2">Price</span></div>
        {qt.items.map((it, i) => (
          <div key={i} className="mb-2 grid grid-cols-12 gap-2">
            <input list="services" value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} className="input col-span-12 md:col-span-5" placeholder="Service" />
            <input value={it.description ?? ""} onChange={(e) => setItem(i, { description: e.target.value })} className="input col-span-12 md:col-span-3" placeholder="What's included" />
            <input type="number" min={1} value={it.qty} onChange={(e) => setItem(i, { qty: Number(e.target.value) })} className="input col-span-3 md:col-span-1" />
            <input type="number" min={0} value={it.price} onChange={(e) => setItem(i, { price: Number(e.target.value) })} className="input col-span-7 md:col-span-2" />
            <button onClick={() => set({ items: qt.items.filter((_, n) => n !== i) })} className="btn-ghost col-span-2 md:col-span-1" aria-label="Remove line"><Trash2 size={15} /></button>
          </div>
        ))}
        <datalist id="services">{SERVICES.map((s) => <option key={s} value={s} />)}</datalist>
        <button onClick={() => set({ items: [...qt.items, { name: "", qty: 1, price: 0 }] })} className="btn-soft mt-1"><Plus size={15} /> Add line</button>
        <div className="mt-4 grid gap-3 border-t border-line pt-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2"><div><label className="label">Discount</label><input type="number" value={qt.discount} onChange={(e) => set({ discount: Number(e.target.value) })} className="input" /></div><div><label className="label">VAT %</label><input type="number" value={qt.vat_pct} onChange={(e) => set({ vat_pct: Number(e.target.value) })} className="input" /></div></div>
            <div><label className="label">Valid until</label><input type="date" value={qt.valid_until ?? ""} onChange={(e) => set({ valid_until: e.target.value })} className="input" /></div>
            <div><label className="label">Notes and terms</label><textarea value={qt.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} rows={3} className="input" placeholder="Timeline, revisions, what's not included" /></div>
          </div>
          <div className="space-y-1 self-end text-sm">
            <Row k="Subtotal" v={fmt(t.subtotal)} />{qt.discount > 0 && <Row k="Discount" v={`- ${fmt(qt.discount)}`} />}<Row k={`VAT ${qt.vat_pct}%`} v={fmt(t.vatAmount)} />
            <div className="flex justify-between border-t border-line pt-2 text-lg font-semibold"><span>Total</span><span className="tabular-nums">{fmt(t.total)}</span></div>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={save} disabled={p || !qt.title} className="btn-primary">{p ? "Saving..." : "Save quote"}</button>
        {qt.id && <a href={`/print/quote/${qt.id}`} target="_blank" className="btn-ghost"><Printer size={15} /> Print or save PDF</a>}
        {msg && <span className="self-center text-sm text-zinc-400">{msg}</span>}
      </div>
    </div>
  );
}
const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between text-zinc-300"><span>{k}</span><span className="tabular-nums">{v}</span></div>;
