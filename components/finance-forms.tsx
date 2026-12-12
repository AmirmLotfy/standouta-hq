"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Loader2, RefreshCw, Check, Trash2, ArrowLeftRight, BookPlus, Pencil, Undo2, Landmark } from "lucide-react";
import { Dialog } from "@/components/doc-editor";
import { saveBill, payBill, deleteBill, saveTransfer, deleteTransfer, saveAccount, manualEntry, reverseManual, openingBalances, saveRates, syncNow, type BillInput } from "@/app/finance-actions";

export type Acct = { id: string; code: string; name: string; type: string; subtype: string | null; currency: string | null; is_money: boolean; is_system: boolean; active: boolean; name_ar?: string | null };
type Opt = { id: string; name: string };
const CUR = ["SAR", "EGP", "USD", "AED"];
const VAT: Record<string, number> = { SAR: 15, EGP: 14, AED: 5, USD: 0 };
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
const F = ({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) => <label className={`block ${wide ? "sm:col-span-2" : ""}`}><span className="label mb-1 block">{label}</span>{children}</label>;

function useRun() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => start(async () => { const r = await fn(); if (!r.ok) return setErr(r.error ?? "That didn't work"); setErr(null); after?.(); router.refresh(); });
  return { busy, err, run, setErr };
}

export function SyncButton() {
  const { busy, err, run } = useRun();
  return <span className="inline-flex items-center gap-2"><button onClick={() => run(() => syncNow())} disabled={busy} className="btn-ghost py-1.5 text-sm" title="Re-check every invoice, payment and bill against the books">{busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Update the books</button>{err && <span className="text-xs text-coral">{err}</span>}</span>;
}

export function BillButton({ accounts, clients, projects, vendors, initial, label = "Add a cost" }: { accounts: Acct[]; clients: Opt[]; projects: (Opt & { client_id: string | null })[]; vendors: string[]; initial?: (BillInput & { id: string }) | null; label?: string }) {
  const [open, setOpen] = useState(false);
  return <>
    {initial ? <button onClick={() => setOpen(true)} className="rounded-full p-1.5 text-zinc-500 hover:bg-raised hover:text-zinc-200" aria-label="Edit"><Pencil size={14} /></button>
      : <button onClick={() => setOpen(true)} className="btn-primary py-1.5 text-sm"><Plus size={15} /> {label}</button>}
    {open && <BillDialog accounts={accounts} clients={clients} projects={projects} vendors={vendors} initial={initial ?? null} onClose={() => setOpen(false)} />}
  </>;
}

function BillDialog({ accounts, clients, projects, vendors, initial, onClose }: { accounts: Acct[]; clients: Opt[]; projects: (Opt & { client_id: string | null })[]; vendors: string[]; initial: (BillInput & { id: string }) | null; onClose: () => void }) {
  const costs = accounts.filter((a) => a.type === "expense" && a.active);
  const money = accounts.filter((a) => a.is_money && a.active);
  const [b, setB] = useState<BillInput>(initial ?? { bill_date: today(), description: "", account_id: costs.find((a) => a.code === "5400")?.id ?? costs[0]?.id ?? "", currency: "EGP", amount: 0, vat: 0, paid: true, paid_on: today(), paid_from: null, billable: false, repeat_monthly: false });
  const [vatOn, setVatOn] = useState((initial?.vat ?? 0) > 0);
  const { busy, err, run } = useRun();
  const set = (p: Partial<BillInput>) => setB((x) => ({ ...x, ...p }));
  const fit = money.filter((a) => a.currency === b.currency).sort((x, y) => Number(/bank/i.test(y.name)) - Number(/bank/i.test(x.name)));
  const vat = vatOn ? Math.round(Number(b.amount || 0) * (VAT[b.currency] ?? 0)) / 100 : 0;
  return (
    <Dialog title={initial ? "Edit cost" : "Add a cost"} onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2">
        <F label="What for" wide><input autoFocus value={b.description} onChange={(e) => set({ description: e.target.value })} placeholder="Figma, May" className="input" dir="auto" /></F>
        <F label="Paid to"><input list="vendors" value={b.vendor ?? ""} onChange={(e) => set({ vendor: e.target.value })} placeholder="Vendor or freelancer" className="input" /><datalist id="vendors">{vendors.map((v) => <option key={v} value={v} />)}</datalist></F>
        <F label="Kind of cost"><select value={b.account_id} onChange={(e) => set({ account_id: e.target.value })} className="input">{costs.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></F>
        <F label="Amount before VAT"><input type="number" min={0} step="any" value={b.amount || ""} onChange={(e) => set({ amount: Number(e.target.value) })} className="input" /></F>
        <F label="Currency"><select value={b.currency} onChange={(e) => set({ currency: e.target.value, paid_from: null })} className="input">{CUR.map((c) => <option key={c}>{c}</option>)}</select></F>
        <F label="Date"><input type="date" value={b.bill_date} onChange={(e) => set({ bill_date: e.target.value })} className="input [color-scheme:dark]" /></F>
        <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={vatOn} onChange={(e) => setVatOn(e.target.checked)} className="accent-citron" /> Includes VAT we can reclaim{vatOn && VAT[b.currency] ? ` (${VAT[b.currency]}% = ${vat})` : ""}</label>
        <F label="For a client (optional)"><select value={b.client_id ?? ""} onChange={(e) => set({ client_id: e.target.value || null, project_id: null })} className="input"><option value="">Standouta itself</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></F>
        {b.client_id ? <F label="Project"><select value={b.project_id ?? ""} onChange={(e) => set({ project_id: e.target.value || null })} className="input"><option value="">Any</option>{projects.filter((p) => p.client_id === b.client_id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></F> : <span />}
        {b.client_id && <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={!!b.billable} onChange={(e) => set({ billable: e.target.checked })} className="accent-citron" /> We'll charge this back to the client</label>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!b.paid} onChange={(e) => set({ paid: e.target.checked, paid_on: e.target.checked ? b.paid_on ?? b.bill_date : null })} className="accent-citron" /> Already paid</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!b.repeat_monthly} onChange={(e) => set({ repeat_monthly: e.target.checked })} className="accent-citron" /> Repeats every month</label>
        {b.paid ? <>
          <F label="Paid on"><input type="date" value={b.paid_on ?? b.bill_date} onChange={(e) => set({ paid_on: e.target.value })} className="input [color-scheme:dark]" /></F>
          <F label="Paid from">{fit.length ? <select value={b.paid_from ?? fit[0].id} onChange={(e) => set({ paid_from: e.target.value })} className="input">{fit.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select> : <p className="pt-2 text-xs text-coral">No {b.currency} account yet. Add one under Books.</p>}</F>
        </> : <F label="Due on"><input type="date" value={b.due_date ?? ""} onChange={(e) => set({ due_date: e.target.value })} className="input [color-scheme:dark]" /></F>}
        <F label="Receipt link (optional)" wide><input value={b.receipt_url ?? ""} onChange={(e) => set({ receipt_url: e.target.value })} placeholder="https://drive.google.com/..." className="input" /></F>
      </div>
      {err && <p className="mt-2 text-sm text-coral">{err}</p>}
      <div className="mt-4 flex justify-end gap-2"><button onClick={onClose} className="btn-ghost">Cancel</button>
        <button disabled={busy} onClick={() => run(() => saveBill({ ...b, vat, paid_from: b.paid ? b.paid_from ?? fit[0]?.id ?? null : null }, initial?.id), onClose)} className="btn-primary">{busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save</button></div>
    </Dialog>
  );
}

export function BillActions({ id, paid, currency, accounts }: { id: string; paid: boolean; currency: string; accounts: Acct[] }) {
  const { busy, err, run } = useRun();
  const fit = accounts.filter((a) => a.is_money && a.active && a.currency === currency).sort((x, y) => Number(/bank/i.test(y.name)) - Number(/bank/i.test(x.name)));
  return <span className="inline-flex items-center gap-1">
    {!paid && fit.length > 0 && <button disabled={busy} onClick={() => run(() => payBill(id, today(), fit[0].id))} className="chip bg-citron/15 py-1 text-[11px] text-citron">Mark paid</button>}
    <button disabled={busy} onClick={() => confirm("Remove this cost? The books are corrected too.") && run(() => deleteBill(id))} className="rounded-full p-1.5 text-zinc-500 hover:text-coral" aria-label="Remove"><Trash2 size={14} /></button>
    {err && <span className="text-[11px] text-coral">{err}</span>}
  </span>;
}

export function TransferButton({ accounts, team }: { accounts: Acct[]; team: Opt[] }) {
  const [open, setOpen] = useState(false);
  const money = accounts.filter((a) => a.is_money && a.active);
  const [t, setT] = useState<{ kind: "transfer" | "capital" | "drawing" | "share_payout"; moved_on: string; from_account: string; to_account: string; amount: number; received: number | null; member_id: string; note: string }>({ kind: "transfer", moved_on: today(), from_account: money[0]?.id ?? "", to_account: money[1]?.id ?? "", amount: 0, received: null, member_id: "", note: "" });
  const { busy, err, run } = useRun();
  const from = money.find((a) => a.id === t.from_account), to = money.find((a) => a.id === t.to_account);
  const cross = t.kind === "transfer" && from && to && from.currency !== to.currency;
  return <>
    <button onClick={() => setOpen(true)} className="btn-ghost py-1.5 text-sm"><ArrowLeftRight size={15} /> Move money</button>
    {open && (
      <Dialog title="Move money" onClose={() => setOpen(false)}>
        <div className="mb-3 flex flex-wrap gap-1">{([["transfer", "Between our accounts"], ["capital", "Amir puts money in"], ["drawing", "Amir takes money out"], ["share_payout", "Pay a profit share"]] as const).map(([k, l]) => <button key={k} onClick={() => setT({ ...t, kind: k })} className={`chip py-1 ${t.kind === k ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>{l}</button>)}</div>
        <div className="grid gap-3 sm:grid-cols-2">
          {t.kind !== "capital" && <F label="From"><select value={t.from_account} onChange={(e) => setT({ ...t, from_account: e.target.value })} className="input">{money.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></F>}
          {(t.kind === "transfer" || t.kind === "capital") && <F label="Into"><select value={t.to_account} onChange={(e) => setT({ ...t, to_account: e.target.value })} className="input">{money.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></F>}
          {t.kind === "share_payout" && <F label="To"><select value={t.member_id} onChange={(e) => setT({ ...t, member_id: e.target.value })} className="input"><option value="">Pick a person</option>{team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></F>}
          <F label={`Amount${t.kind === "capital" ? (to?.currency ? ` (${to.currency})` : "") : from?.currency ? ` (${from.currency})` : ""}`}><input type="number" min={0} step="any" value={t.amount || ""} onChange={(e) => setT({ ...t, amount: Number(e.target.value) })} className="input" /></F>
          {cross && <F label={`Arrived as (${to!.currency})`}><input type="number" min={0} step="any" value={t.received ?? ""} onChange={(e) => setT({ ...t, received: Number(e.target.value) || null })} className="input" /></F>}
          <F label="Date"><input type="date" value={t.moved_on} onChange={(e) => setT({ ...t, moved_on: e.target.value })} className="input [color-scheme:dark]" /></F>
          <F label="Note" wide><input value={t.note} onChange={(e) => setT({ ...t, note: e.target.value })} className="input" /></F>
        </div>
        {err && <p className="mt-2 text-sm text-coral">{err}</p>}
        <div className="mt-4 flex justify-end gap-2"><button onClick={() => setOpen(false)} className="btn-ghost">Cancel</button><button disabled={busy} onClick={() => run(() => saveTransfer(t), () => setOpen(false))} className="btn-primary">{busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save</button></div>
      </Dialog>
    )}
  </>;
}
export function DeleteTransfer({ id }: { id: string }) {
  const { busy, run } = useRun();
  return <button disabled={busy} onClick={() => confirm("Remove this? The books are corrected too.") && run(() => deleteTransfer(id))} className="rounded-full p-1.5 text-zinc-500 hover:text-coral" aria-label="Remove"><Trash2 size={14} /></button>;
}

export function AccountForm({ a, onDone }: { a?: Acct | null; onDone?: () => void }) {
  const [v, setV] = useState({ id: a?.id ?? null, code: a?.code ?? "", name: a?.name ?? "", name_ar: a?.name_ar ?? "", type: a?.type ?? "asset", subtype: a?.subtype ?? "", currency: a?.currency ?? "SAR", is_money: a ? a.is_money : true, active: a?.active ?? true });
  const { busy, err, run } = useRun();
  return (
    <div className="grid gap-2 sm:grid-cols-6">
      <input value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} placeholder="1040" className="input" />
      <input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="Al Rajhi (SAR)" className="input sm:col-span-2" />
      <select value={v.type} disabled={a?.is_system} onChange={(e) => setV({ ...v, type: e.target.value })} className="input">{["asset", "liability", "equity", "income", "expense"].map((t) => <option key={t}>{t}</option>)}</select>
      {v.type === "asset" ? <label className="flex items-center gap-2 text-xs text-zinc-400"><input type="checkbox" checked={v.is_money} disabled={a?.is_system} onChange={(e) => setV({ ...v, is_money: e.target.checked })} className="accent-citron" /> Bank or cash
        {v.is_money && <select value={v.currency} onChange={(e) => setV({ ...v, currency: e.target.value })} className="input py-1">{CUR.map((c) => <option key={c}>{c}</option>)}</select>}</label>
        : v.type === "expense" ? <select value={v.subtype === "direct" ? "direct" : "operating"} disabled={a?.is_system} onChange={(e) => setV({ ...v, subtype: e.target.value })} className="input"><option value="direct">Cost of client work</option><option value="operating">Running Standouta</option></select> : <span />}
      <div className="flex items-center gap-2">
        {a && !a.is_system && <label className="flex items-center gap-1.5 text-xs text-zinc-400"><input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} className="accent-citron" /> In use</label>}
        <button disabled={busy} onClick={() => run(() => saveAccount(v), () => { if (!a) setV({ ...v, code: "", name: "" }); onDone?.(); })} className="btn-soft py-1.5 text-sm">{busy ? <Loader2 size={14} className="animate-spin" /> : a ? "Save" : <><Plus size={14} /> Add</>}</button>
      </div>
      {err && <p className="text-xs text-coral sm:col-span-6">{err}</p>}
    </div>
  );
}

export function EntryButton({ accounts, clients }: { accounts: Acct[]; clients: Opt[] }) {
  const [open, setOpen] = useState(false);
  const blank = () => ({ account_id: "", debit: 0, credit: 0, client_id: "" });
  const [e, setE] = useState({ date: today(), memo: "", currency: "SAR", lines: [blank(), blank()] });
  const { busy, err, run } = useRun();
  const d = e.lines.reduce((a, l) => a + (Number(l.debit) || 0), 0), c = e.lines.reduce((a, l) => a + (Number(l.credit) || 0), 0);
  const setL = (i: number, p: Partial<ReturnType<typeof blank>>) => setE({ ...e, lines: e.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  return <>
    <button onClick={() => setOpen(true)} className="btn-ghost py-1.5 text-sm"><BookPlus size={15} /> Journal entry</button>
    {open && (
      <Dialog title="Journal entry" onClose={() => setOpen(false)}>
        <p className="mb-3 text-xs text-zinc-500">For corrections an accountant asks for. Invoices, payments and costs reach the books on their own.</p>
        <div className="grid gap-2 sm:grid-cols-4">
          <input type="date" value={e.date} onChange={(x) => setE({ ...e, date: x.target.value })} className="input [color-scheme:dark]" />
          <input value={e.memo} onChange={(x) => setE({ ...e, memo: x.target.value })} placeholder="What and why" className="input sm:col-span-2" />
          <select value={e.currency} onChange={(x) => setE({ ...e, currency: x.target.value })} className="input">{CUR.map((k) => <option key={k}>{k}</option>)}</select>
        </div>
        <div className="mt-3 space-y-2">
          {e.lines.map((l, i) => (
            <div key={i} className="grid grid-cols-[1fr_90px_90px] gap-2">
              <select value={l.account_id} onChange={(x) => setL(i, { account_id: x.target.value })} className="input text-sm"><option value="">Account</option>{accounts.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</select>
              <input type="number" min={0} step="any" value={l.debit || ""} onChange={(x) => setL(i, { debit: Number(x.target.value), credit: 0 })} placeholder="Debit" className="input text-sm" />
              <input type="number" min={0} step="any" value={l.credit || ""} onChange={(x) => setL(i, { credit: Number(x.target.value), debit: 0 })} placeholder="Credit" className="input text-sm" />
            </div>
          ))}
          <button onClick={() => setE({ ...e, lines: [...e.lines, blank()] })} className="text-xs text-zinc-400 hover:text-zinc-100">+ Add a line</button>
        </div>
        <p className={`mt-2 text-xs ${Math.abs(d - c) < 0.005 && d > 0 ? "text-emerald-400" : "text-zinc-500"}`}>Debits {d.toFixed(2)} · Credits {c.toFixed(2)}{Math.abs(d - c) >= 0.005 ? ` · off by ${(d - c).toFixed(2)}` : d > 0 ? " · balanced" : ""}</p>
        {err && <p className="mt-2 text-sm text-coral">{err}</p>}
        <div className="mt-4 flex justify-end gap-2"><button onClick={() => setOpen(false)} className="btn-ghost">Cancel</button><button disabled={busy || Math.abs(d - c) >= 0.005 || !d} onClick={() => run(() => manualEntry({ ...e, lines: e.lines.map((l) => ({ ...l, client_id: l.client_id || null })) }), () => setOpen(false))} className="btn-primary">Post entry</button></div>
      </Dialog>
    )}
  </>;
}
export function ReverseButton({ id }: { id: string }) {
  const { busy, err, run } = useRun();
  return <span><button disabled={busy} onClick={() => confirm("Reverse this entry? A mirror entry is posted; nothing is deleted.") && run(() => reverseManual(id))} className="rounded-full p-1 text-zinc-500 hover:text-zinc-200" title="Reverse"><Undo2 size={13} /></button>{err && <span className="text-[11px] text-coral">{err}</span>}</span>;
}

export function OpeningButton({ accounts }: { accounts: Acct[] }) {
  const [open, setOpen] = useState(false);
  const money = accounts.filter((a) => a.is_money && a.active);
  const [date, setDate] = useState(today());
  const [vals, setVals] = useState<Record<string, number>>({});
  const { busy, err, run } = useRun();
  return <>
    <button onClick={() => setOpen(true)} className="btn-ghost py-1.5 text-sm"><Landmark size={15} /> Starting balances</button>
    {open && (
      <Dialog title="Starting balances" onClose={() => setOpen(false)}>
        <p className="mb-3 text-sm text-zinc-400">What each account held on the day you start using HQ for the books. Amounts are in SAR for the report; enter today's value of foreign accounts in SAR.</p>
        <F label="On"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input [color-scheme:dark]" /></F>
        <div className="mt-3 space-y-2">{money.map((a) => <div key={a.id} className="flex items-center gap-3"><span className="flex-1 text-sm">{a.name}</span><input type="number" step="any" value={vals[a.id] ?? ""} onChange={(e) => setVals({ ...vals, [a.id]: Number(e.target.value) })} className="input w-40" placeholder="0" /></div>)}</div>
        {err && <p className="mt-2 text-sm text-coral">{err}</p>}
        <div className="mt-4 flex justify-end gap-2"><button onClick={() => setOpen(false)} className="btn-ghost">Cancel</button><button disabled={busy} onClick={() => run(() => openingBalances(date, Object.entries(vals).map(([account_id, amount]) => ({ account_id, amount }))), () => setOpen(false))} className="btn-primary">Save</button></div>
      </Dialog>
    )}
  </>;
}

export function RatesForm({ rates }: { rates: Record<string, number> }) {
  const [v, setV] = useState(rates);
  const { busy, err, run } = useRun();
  return (
    <div className="flex flex-wrap items-end gap-3">
      {CUR.filter((c) => c !== "SAR").map((c) => <F key={c} label={`1 ${c} in SAR`}><input type="number" step="any" min={0} value={v[c] ?? ""} onChange={(e) => setV({ ...v, [c]: Number(e.target.value) })} className="input w-28" /></F>)}
      <button disabled={busy} onClick={() => run(() => saveRates(v))} className="btn-soft">{busy ? <Loader2 size={14} className="animate-spin" /> : "Save rates"}</button>
      {err && <span className="text-xs text-coral">{err}</span>}
      <p className="w-full text-[11px] text-zinc-500">Used to add up money in different currencies. Each entry keeps the rate from the day it was posted.</p>
    </div>
  );
}
