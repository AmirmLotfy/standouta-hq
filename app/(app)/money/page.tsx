import Link from "next/link";
import { getMe, isLead } from "@/lib/me";
import { q, one } from "@/lib/db";
import { members } from "@/lib/data";
import { saveQuarter } from "@/app/actions";
import { PageHead, Section, Avatar, Bar, Empty } from "@/components/ui";
import { syncLedger, balances, profitAndLoss, monthly, receivables, vatReport, clientProfit, fx } from "@/lib/ledger";
import { SyncButton, BillButton, BillActions, TransferButton, DeleteTransfer, AccountForm, EntryButton, ReverseButton, OpeningButton, RatesForm, type Acct } from "@/components/finance-forms";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, ExternalLink } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata = { title: "Finance · Standouta HQ" };

const fmt = (n: number, cur = "SAR") => `${n < 0 ? "-" : ""}${Math.abs(Math.round(n)).toLocaleString("en-US")} ${cur}`;
const fmt2 = (n: number, cur = "SAR") => `${n < 0 ? "-" : ""}${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
const iso = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
const TABS = [["overview", "Overview"], ["income", "Money in"], ["costs", "Money out"], ["clients", "Clients"], ["reports", "Reports"], ["books", "Books"], ["targets", "Targets & shares"]] as const;

function periodFrom(sp: { p?: string; from?: string; to?: string }) {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  const y = now.getFullYear(), m = now.getMonth(), qtr = Math.floor(m / 3);
  const p = sp.p ?? "quarter";
  if (sp.from && sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) return { key: "custom", from: sp.from, to: sp.to, label: `${sp.from} to ${sp.to}` };
  if (p === "month") return { key: p, from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)), label: now.toLocaleDateString("en-GB", { month: "long", year: "numeric" }) };
  if (p === "lastquarter") { const lq = qtr === 0 ? 3 : qtr - 1, ly = qtr === 0 ? y - 1 : y; return { key: p, from: iso(new Date(ly, lq * 3, 1)), to: iso(new Date(ly, lq * 3 + 3, 0)), label: `Q${lq + 1} ${ly}` }; }
  if (p === "year") return { key: p, from: `${y}-01-01`, to: `${y}-12-31`, label: String(y) };
  if (p === "lastyear") return { key: p, from: `${y - 1}-01-01`, to: `${y - 1}-12-31`, label: String(y - 1) };
  return { key: "quarter", from: iso(new Date(y, qtr * 3, 1)), to: iso(new Date(y, qtr * 3 + 3, 0)), label: `Q${qtr + 1} ${y}` };
}

export default async function Finance({ searchParams }: { searchParams: Promise<{ tab?: string; p?: string; from?: string; to?: string; y?: string; q?: string }> }) {
  const me = await getMe();
  const sp = await searchParams;
  const lead = isLead(me.role), owner = me.role === "owner";
  const tab = lead ? (TABS.some(([k]) => k === sp.tab) ? sp.tab! : "overview") : "targets";
  const per = periodFrom(sp);
  if (lead && tab !== "targets") await syncLedger().catch((e) => console.error("ledger sync", e));
  const link = (patch: Record<string, string | undefined>) => { const u = new URLSearchParams(Object.entries({ tab, p: per.key === "custom" ? undefined : per.key, from: per.key === "custom" ? per.from : undefined, to: per.key === "custom" ? per.to : undefined, ...patch }).filter(([, v]) => v) as [string, string][]); return `/money?${u}`; };
  const accts = lead ? await q<Acct>("select id, code, name, name_ar, type, subtype, currency, is_money, is_system, active from fin_accounts order by code") : [];

  return (
    <div className="space-y-5">
      <PageHead title="Finance" sub={lead ? "Standouta's money, the clients' balances and the books, kept in step with every invoice, payment and cost." : "This quarter's targets and how profit is shared."}
        actions={lead && tab !== "targets" ? <SyncButton /> : undefined} />
      {lead && (
        <div className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 md:mx-0 md:px-0">
          {TABS.filter(([k]) => k !== "books" || owner).map(([k, l]) => <Link key={k} href={link({ tab: k })} className={`shrink-0 border-b-2 px-3 py-2 text-sm ${tab === k ? "border-citron text-mineral" : "border-transparent text-zinc-500 hover:text-zinc-200"}`}>{l}</Link>)}
        </div>
      )}
      {lead && ["overview", "clients", "reports"].includes(tab) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {[["month", "This month"], ["quarter", "This quarter"], ["lastquarter", "Last quarter"], ["year", "This year"], ["lastyear", "Last year"]].map(([k, l]) => <Link key={k} href={link({ p: k, from: undefined, to: undefined })} className={`chip py-1.5 ${per.key === k ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>{l}</Link>)}
          <form className="ml-auto flex items-center gap-1.5 text-xs text-zinc-500"><input type="hidden" name="tab" value={tab} /><input type="date" name="from" defaultValue={per.from} className="input w-36 py-1 text-xs [color-scheme:dark]" />to<input type="date" name="to" defaultValue={per.to} className="input w-36 py-1 text-xs [color-scheme:dark]" /><button className="btn-soft py-1 text-xs">Show</button></form>
        </div>
      )}
      {tab === "overview" && <Overview per={per} link={link} />}
      {tab === "income" && <Income />}
      {tab === "costs" && <Costs accts={accts} owner={owner} />}
      {tab === "clients" && <Clients per={per} />}
      {tab === "reports" && <Reports per={per} />}
      {tab === "books" && owner && <Books accts={accts} />}
      {tab === "targets" && <Targets me={me} sp={sp} />}
    </div>
  );
}

// ---------- Overview ----------
async function Overview({ per, link }: { per: ReturnType<typeof periodFrom>; link: (p: Record<string, string | undefined>) => string }) {
  const [pl, months, bal, ar, due, rates] = await Promise.all([profitAndLoss(per), monthly(12), balances(iso(new Date())), receivables(),
    q<{ id: string; description: string; vendor: string | null; due_date: string | null; amount: string; vat: string; currency: string }>("select b.id, b.description, v.name vendor, b.due_date, b.amount, b.vat, b.currency from bills b left join vendors v on v.id = b.vendor_id where b.paid_on is null order by b.due_date nulls last limit 6"),
    fx()]);
  const cash = bal.filter((a) => a.is_money);
  const cashBase = cash.reduce((s, a) => s + Number(a.base), 0);
  const arBase = ar.reduce((s, r) => s + r.open * (rates[r.currency] ?? 1), 0);
  const overdueBase = ar.reduce((s, r) => s + (r.d30 + r.d60 + r.d90 + r.over90) * (rates[r.currency] ?? 1), 0);
  const max = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label={`Revenue, ${per.label}`} value={fmt(pl.revenue)} />
        <Tile label="Net profit" value={fmt(pl.net)} tone={pl.net < 0 ? "bad" : "good"} sub={pl.revenue ? `${Math.round((pl.net / pl.revenue) * 100)}% margin` : undefined} />
        <Tile label="Cash in all accounts" value={fmt(cashBase)} sub="today, in SAR" />
        <Tile label="Clients owe us" value={fmt(arBase)} sub={overdueBase > 0 ? `${fmt(overdueBase)} overdue` : "nothing overdue"} tone={overdueBase > 0 ? "warn" : undefined} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Section title="Money in and out, last 12 months" action={<span className="text-[11px] text-zinc-500">SAR</span>}>
          <svg viewBox="0 0 480 150" className="h-44 w-full" role="img" aria-label="Monthly income and costs">
            {months.map((m, i) => {
              const x = i * 40 + 6, hi = (m.income / max) * 118, he = (m.expense / max) * 118;
              return <g key={m.month}>
                <rect x={x} y={124 - hi} width={13} height={Math.max(hi, 1)} rx={2} fill="#e5f06a"><title>{`${m.month} in ${fmt(m.income)}`}</title></rect>
                <rect x={x + 15} y={124 - he} width={13} height={Math.max(he, 1)} rx={2} fill="#f08472" opacity={0.85}><title>{`${m.month} out ${fmt(m.expense)}`}</title></rect>
                <text x={x + 14} y={142} textAnchor="middle" fontSize={9} fill="#8a8c85">{new Date(m.month + "-01T12:00:00").toLocaleDateString("en-GB", { month: "short" })}</text>
              </g>;
            })}
          </svg>
          <div className="flex gap-4 text-[11px] text-zinc-500"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-citron" />Earned</span><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-coral" />Spent</span></div>
        </Section>
        <Section title="Bank and cash">
          {cash.length === 0 ? <Empty>No accounts yet.</Empty> : <ul className="divide-y divide-line">{cash.map((a) => <li key={a.id} className="flex items-center justify-between py-2 text-sm"><span>{a.name}</span><span className="tabular-nums">{fmt2(Number(a.native), a.currency ?? "SAR")}</span></li>)}</ul>}
        </Section>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Who owes us" action={<Link href={link({ tab: "clients" })} className="text-xs text-zinc-400 hover:text-citron">All clients</Link>}>
          {ar.length === 0 ? <Empty>Every sent invoice is paid.</Empty> : <ul className="divide-y divide-line">{ar.slice(0, 6).map((r) => (
            <li key={r.client_id + r.currency} className="flex items-center justify-between gap-2 py-2 text-sm"><Link href={`/clients/${r.client_id}?tab=billing`} className="truncate hover:text-citron">{r.client}</Link>
              <span className="flex items-center gap-2 tabular-nums">{r.d30 + r.d60 + r.d90 + r.over90 > 0 && <AlertTriangle size={13} className="text-coral" />}{fmt2(r.open, r.currency)}</span></li>))}</ul>}
        </Section>
        <Section title="Bills to pay" action={<Link href={link({ tab: "costs" })} className="text-xs text-zinc-400 hover:text-citron">All costs</Link>}>
          {due.length === 0 ? <Empty>No unpaid bills.</Empty> : <ul className="divide-y divide-line">{due.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-2 py-2 text-sm"><span className="truncate">{b.vendor ? `${b.vendor}: ` : ""}{b.description}</span>
              <span className={`shrink-0 tabular-nums ${b.due_date && b.due_date < iso(new Date()) ? "text-coral" : ""}`}>{fmt2(Number(b.amount) + Number(b.vat), b.currency)}{b.due_date ? ` · ${new Date(b.due_date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}</span></li>))}</ul>}
        </Section>
      </div>
    </>
  );
}
function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "bad" | "warn" }) {
  return <div className="card p-4"><div className="text-xs text-zinc-500">{label}</div><div className={`mt-1 text-xl font-semibold tabular-nums ${tone === "bad" ? "text-coral" : ""}`}>{value}</div>{sub && <div className={`mt-0.5 text-[11px] ${tone === "warn" ? "text-coral" : "text-zinc-500"}`}>{sub}</div>}</div>;
}

// ---------- Money in ----------
async function Income() {
  const [invoices, pays] = await Promise.all([
    q<{ id: string; number: string; title: string; client: string | null; client_id: string | null; status: string; currency: string; total: number; paid_amount: string; due_date: string | null; issue_date: string }>(`
      select d.id, d.number, d.title, c.name client, d.client_id, d.status, d.currency, d.paid_amount, d.due_date, d.issue_date,
        coalesce((select sum(l.debit) from journal_lines l join journal_entries e on e.id = l.entry_id where e.source_kind = 'invoice' and e.source_id = d.id and e.reversed_by is null and l.account_id = (select id from fin_accounts where code = '1100')), 0)::float total
      from docs d left join clients c on c.id = d.client_id where d.kind = 'invoice' and not d.is_template and d.status <> 'draft' and d.status <> 'void' order by d.issue_date desc limit 100`),
    q<{ id: string; amount: string; paid_on: string; method: string | null; number: string; doc_id: string; client: string | null; currency: string; account: string | null }>(`
      select p.id, p.amount, p.paid_on, p.method, d.number, d.id doc_id, c.name client, d.currency, a.name account from payments p join docs d on d.id = p.doc_id left join clients c on c.id = d.client_id left join fin_accounts a on a.id = p.account_id order by p.paid_on desc, p.created_at desc limit 50`),
  ]);
  const today = iso(new Date());
  return (
    <>
      <Section title="Invoices" action={<Link href="/docs?kind=invoice" className="text-xs text-zinc-400 hover:text-citron">Open quotes & invoices</Link>}>
        {invoices.length === 0 ? <Empty>No invoices sent yet. Invoices reach the books when they're sent.</Empty> : (
          <div className="-mx-4 overflow-x-auto px-4"><table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left text-xs text-zinc-500"><th className="pb-2 font-normal">Invoice</th><th className="pb-2 font-normal">Client</th><th className="pb-2 font-normal">Issued</th><th className="pb-2 font-normal">Due</th><th className="pb-2 text-right font-normal">Total</th><th className="pb-2 text-right font-normal">Left to pay</th></tr></thead>
            <tbody className="divide-y divide-line">{invoices.map((d) => {
              const left = Math.max(0, d.total - Number(d.paid_amount || 0));
              const late = left > 0.009 && d.due_date && String(d.due_date).slice(0, 10) < today;
              return <tr key={d.id}><td className="py-2"><Link href={`/docs/${d.id}`} className="hover:text-citron">{d.number}</Link><div className="max-w-[220px] truncate text-[11px] text-zinc-500">{d.title}</div></td>
                <td>{d.client_id ? <Link href={`/clients/${d.client_id}?tab=billing`} className="hover:text-citron">{d.client}</Link> : "-"}</td>
                <td className="text-zinc-400">{String(d.issue_date).slice(0, 10)}</td><td className={late ? "text-coral" : "text-zinc-400"}>{d.due_date ? String(d.due_date).slice(0, 10) : "-"}</td>
                <td className="text-right tabular-nums">{fmt2(d.total, d.currency)}</td><td className={`text-right tabular-nums ${left > 0.009 ? (late ? "text-coral" : "") : "text-emerald-400"}`}>{left > 0.009 ? fmt2(left, d.currency) : "Paid"}</td></tr>;
            })}</tbody></table></div>
        )}
      </Section>
      <Section title="Payments received">
        {pays.length === 0 ? <Empty>No payments yet. Record one from the invoice with Payment.</Empty> : <ul className="divide-y divide-line">{pays.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-2 text-sm"><ArrowDownLeft size={15} className="text-citron" /><div className="min-w-0 flex-1"><div className="truncate">{p.client ?? "Client"} · <Link href={`/docs/${p.doc_id}`} className="hover:text-citron">{p.number}</Link></div><div className="text-[11px] text-zinc-500">{String(p.paid_on).slice(0, 10)}{p.method ? ` · ${p.method}` : ""}{p.account ? ` · into ${p.account}` : ""}</div></div><span className="tabular-nums text-emerald-300">+{fmt2(Number(p.amount), p.currency)}</span></li>))}</ul>}
      </Section>
    </>
  );
}

// ---------- Money out ----------
async function Costs({ accts, owner }: { accts: Acct[]; owner: boolean }) {
  const [bills, clients, projects, vendors, transfers, team] = await Promise.all([
    q<{ id: string; bill_date: string; due_date: string | null; description: string; vendor: string | null; account: string; account_id: string; currency: string; amount: string; vat: string; client: string | null; client_id: string | null; project_id: string | null; billable: boolean; paid_on: string | null; paid_from: string | null; repeat_monthly: boolean; reference: string | null; receipt_url: string | null }>(`
      select b.*, v.name vendor, a.name account, c.name client from bills b left join vendors v on v.id = b.vendor_id join fin_accounts a on a.id = b.account_id left join clients c on c.id = b.client_id order by b.bill_date desc, b.created_at desc limit 150`),
    q<{ id: string; name: string }>("select id, name from clients where status <> 'past' order by name"),
    q<{ id: string; name: string; client_id: string | null }>("select id, name, client_id from projects order by created_at desc limit 200"),
    q<{ name: string }>("select name from vendors order by name"),
    owner ? q<{ id: string; kind: string; moved_on: string; amount: string; received: string | null; note: string | null; from_name: string | null; to_name: string | null; from_cur: string | null; to_cur: string | null; member: string | null }>(`
      select t.*, fa.name from_name, ta.name to_name, fa.currency from_cur, ta.currency to_cur, m.full_name member from transfers t left join fin_accounts fa on fa.id = t.from_account left join fin_accounts ta on ta.id = t.to_account left join members m on m.user_id = t.member_id order by t.moved_on desc limit 50`) : Promise.resolve([]),
    members(),
  ]);
  const KIND: Record<string, string> = { transfer: "Transfer", capital: "Amir put in", drawing: "Amir took out", share_payout: "Profit share" };
  return (
    <>
      <Section title="Costs and bills" action={<BillButton accounts={accts} clients={clients} projects={projects} vendors={vendors.map((v) => v.name)} />}>
        {bills.length === 0 ? <Empty>No costs yet. Add tools, freelancers, ad spend, rent and salaries here; repeating ones come back each month on their own.</Empty> : (
          <ul className="divide-y divide-line">{bills.map((b) => {
            const total = Number(b.amount) + Number(b.vat);
            return <li key={b.id} className="flex items-center gap-3 py-2.5 text-sm">
              <ArrowUpRight size={15} className={b.paid_on ? "text-coral" : "text-zinc-500"} />
              <div className="min-w-0 flex-1"><div className="truncate" dir="auto">{b.vendor ? `${b.vendor}: ` : ""}{b.description}</div>
                <div className="text-[11px] text-zinc-500">{String(b.bill_date).slice(0, 10)} · {b.account}{b.client ? ` · for ${b.client}${b.billable ? " (to charge back)" : ""}` : ""}{b.repeat_monthly ? " · monthly" : ""}{b.paid_on ? "" : b.due_date ? ` · due ${String(b.due_date).slice(0, 10)}` : " · not paid yet"}
                  {b.receipt_url && <a href={b.receipt_url} target="_blank" rel="noreferrer noopener" className="ml-1 inline-flex items-center gap-0.5 text-blue hover:underline">receipt<ExternalLink size={10} /></a>}</div></div>
              <span className="tabular-nums">{fmt2(total, b.currency)}</span>
              <BillButton accounts={accts} clients={clients} projects={projects} vendors={vendors.map((v) => v.name)} initial={{ id: b.id, bill_date: String(b.bill_date).slice(0, 10), due_date: b.due_date ? String(b.due_date).slice(0, 10) : null, vendor: b.vendor, description: b.description, account_id: b.account_id, currency: b.currency, amount: Number(b.amount), vat: Number(b.vat), client_id: b.client_id, project_id: b.project_id, billable: b.billable, paid: !!b.paid_on, paid_on: b.paid_on ? String(b.paid_on).slice(0, 10) : null, paid_from: b.paid_from, repeat_monthly: b.repeat_monthly, reference: b.reference, receipt_url: b.receipt_url }} />
              <BillActions id={b.id} paid={!!b.paid_on} currency={b.currency} accounts={accts} />
            </li>;
          })}</ul>
        )}
      </Section>
      {owner && (
        <Section title="Moving money" action={<TransferButton accounts={accts} team={team.map((t) => ({ id: t.user_id, name: t.full_name }))} />}>
          {transfers.length === 0 ? <Empty>Transfers between accounts, money you put in or take out, and profit-share payouts show here.</Empty> : <ul className="divide-y divide-line">{transfers.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-2 text-sm"><div className="min-w-0 flex-1"><div>{KIND[t.kind]}{t.member ? ` to ${t.member}` : ""}{t.note ? `: ${t.note}` : ""}</div><div className="text-[11px] text-zinc-500">{String(t.moved_on).slice(0, 10)} · {[t.from_name, t.to_name].filter(Boolean).join(" to ")}</div></div>
              <span className="tabular-nums">{fmt2(Number(t.amount), (t.kind === "capital" ? t.to_cur : t.from_cur) ?? "SAR")}</span><DeleteTransfer id={t.id} /></li>))}</ul>}
        </Section>
      )}
    </>
  );
}

// ---------- Clients ----------
async function Clients({ per }: { per: ReturnType<typeof periodFrom> }) {
  const [ar, profit] = await Promise.all([receivables(), clientProfit(per)]);
  return (
    <>
      <Section title="What clients owe, by how late it is">
        {ar.length === 0 ? <Empty>Every sent invoice is paid.</Empty> : (
          <div className="-mx-4 overflow-x-auto px-4"><table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left text-xs text-zinc-500"><th className="pb-2 font-normal">Client</th><th className="pb-2 text-right font-normal">Not due yet</th><th className="pb-2 text-right font-normal">1 to 30 days</th><th className="pb-2 text-right font-normal">31 to 60</th><th className="pb-2 text-right font-normal">61 to 90</th><th className="pb-2 text-right font-normal">Over 90</th><th className="pb-2 text-right font-normal">Total</th></tr></thead>
            <tbody className="divide-y divide-line">{ar.map((r) => (
              <tr key={r.client_id + r.currency}><td className="py-2"><Link href={`/clients/${r.client_id}?tab=billing`} className="hover:text-citron">{r.client}</Link></td>
                {[r.current, r.d30, r.d60, r.d90, r.over90].map((v, i) => <td key={i} className={`text-right tabular-nums ${v > 0 && i > 0 ? "text-coral" : "text-zinc-400"}`}>{v > 0 ? fmt2(v, r.currency) : "-"}</td>)}
                <td className="text-right font-medium tabular-nums">{fmt2(r.open, r.currency)}</td></tr>))}</tbody></table></div>
        )}
      </Section>
      <Section title={`Profit by client, ${per.label}`} action={<span className="text-[11px] text-zinc-500">SAR · costs are the ones tagged to the client</span>}>
        {profit.length === 0 ? <Empty>No client income or costs in this period.</Empty> : <ul className="space-y-3">{profit.map((c) => {
          const m = c.revenue > 0 ? Math.round((c.profit / c.revenue) * 100) : null;
          return <li key={c.client_id}><div className="flex items-center justify-between text-sm"><Link href={`/clients/${c.client_id}?tab=billing`} className="hover:text-citron">{c.client}</Link><span className="tabular-nums">{fmt(c.profit)}{m !== null && <span className={`ml-2 text-xs ${m < 30 ? "text-coral" : "text-zinc-500"}`}>{m}%</span>}</span></div>
            <div className="mt-1 text-[11px] text-zinc-500">Earned {fmt(c.revenue)} · spent {fmt(c.costs)}</div><div className="mt-1"><Bar value={Math.max(0, c.profit)} max={Math.max(1, ...profit.map((x) => x.revenue))} color="#e5f06a" /></div></li>;
        })}</ul>}
      </Section>
    </>
  );
}

// ---------- Reports ----------
async function Reports({ per }: { per: ReturnType<typeof periodFrom> }) {
  const [pl, bal, vat] = await Promise.all([profitAndLoss(per), balances(per.to), vatReport(per)]);
  const group = (t: string) => bal.filter((a) => a.type === t && Math.abs(Number(a.base)) > 0.004);
  const sign = (t: string) => (t === "asset" ? 1 : -1);
  const tot = (t: string) => group(t).reduce((s, a) => s + Number(a.base) * sign(t), 0);
  // Profit not yet closed into retained earnings is part of equity on the balance sheet.
  const ytd = bal.filter((a) => a.type === "income" || a.type === "expense").reduce((s, a) => s - Number(a.base), 0);
  const Row = ({ k, v, strong, indent }: { k: string; v: number; strong?: boolean; indent?: boolean }) => <div className={`flex justify-between py-1 text-sm ${strong ? "border-t border-line pt-2 font-semibold" : ""} ${indent ? "pl-3 text-zinc-400" : ""}`}><span>{k}</span><span className="tabular-nums">{fmt2(v)}</span></div>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title={`Profit and loss, ${per.label}`} action={<span className="text-[11px] text-zinc-500">SAR</span>}>
        <Row k="Revenue" v={pl.revenue} />
        {pl.rows.filter((r) => r.type === "income" && r.subtype === "revenue").map((r) => <Row key={r.id} k={r.name} v={r.amount} indent />)}
        <Row k="Cost of client work" v={-pl.direct} />
        {pl.rows.filter((r) => r.type === "expense" && r.subtype === "direct").map((r) => <Row key={r.id} k={r.name} v={-r.amount} indent />)}
        <Row k="Gross profit" v={pl.gross} strong />
        <Row k="Running Standouta" v={-pl.operating} />
        {pl.rows.filter((r) => r.type === "expense" && r.subtype !== "direct").map((r) => <Row key={r.id} k={r.name} v={-r.amount} indent />)}
        {pl.otherIncome !== 0 && <Row k="Other income and currency differences" v={pl.otherIncome} />}
        <Row k="Net profit" v={pl.net} strong />
      </Section>
      <Section title={`Balance sheet on ${per.to}`} action={<span className="text-[11px] text-zinc-500">SAR</span>}>
        <Row k="What Standouta has" v={tot("asset")} />{group("asset").map((a) => <Row key={a.id} k={a.name} v={Number(a.base)} indent />)}
        <Row k="What it owes" v={tot("liability")} />{group("liability").map((a) => <Row key={a.id} k={a.name} v={-Number(a.base)} indent />)}
        <Row k="Owner's share" v={tot("equity") + ytd} />{group("equity").map((a) => <Row key={a.id} k={a.name} v={-Number(a.base)} indent />)}<Row k="Profit not yet closed" v={ytd} indent />
        <Row k="Owes plus owner's share" v={tot("liability") + tot("equity") + ytd} strong />
        {Math.abs(tot("asset") - (tot("liability") + tot("equity") + ytd)) > 0.05 && <p className="mt-2 text-xs text-coral">The two sides differ. Press Update the books, then check manual entries.</p>}
      </Section>
      <Section title={`VAT, ${per.label}`}>
        {vat.length === 0 ? <Empty>No VAT in this period.</Empty> : (
          <table className="w-full text-sm"><thead><tr className="text-left text-xs text-zinc-500"><th className="pb-2 font-normal">Currency</th><th className="pb-2 text-right font-normal">Collected</th><th className="pb-2 text-right font-normal">Paid on costs</th><th className="pb-2 text-right font-normal">To pay</th></tr></thead>
            <tbody className="divide-y divide-line">{vat.map((v) => <tr key={v.currency}><td className="py-2">{v.currency === "SAR" ? "Saudi (SAR)" : v.currency === "EGP" ? "Egypt (EGP)" : v.currency}</td><td className="text-right tabular-nums">{fmt2(v.collected, v.currency)}</td><td className="text-right tabular-nums">{fmt2(v.paid, v.currency)}</td><td className="text-right font-medium tabular-nums">{fmt2(v.collected - v.paid, v.currency)}</td></tr>)}</tbody></table>
        )}
        <p className="mt-2 text-[11px] text-zinc-500">A guide for your VAT return. Saudi returns go to ZATCA and Egyptian ones to the ETA; your accountant files them.</p>
      </Section>
      <Section title="Export">
        <p className="mb-3 text-sm text-zinc-400">Every journal line in this period, for your accountant or Excel.</p>
        <a href={`/api/finance/export?from=${per.from}&to=${per.to}`} className="btn-soft">Download journal (CSV)</a>
      </Section>
    </div>
  );
}

// ---------- Books (Amir) ----------
async function Books({ accts }: { accts: Acct[] }) {
  const [bal, entries, clients, rates] = await Promise.all([
    balances(iso(new Date())),
    q<{ id: string; entry_date: string; memo: string; source_kind: string; currency: string; reversed_by: string | null; reverses: string | null; lines: { code: string; name: string; debit: number; credit: number }[] }>(`
      select e.id, e.entry_date, e.memo, e.source_kind, e.currency, e.reversed_by, e.reverses,
        (select json_agg(json_build_object('code', a.code, 'name', a.name, 'debit', l.debit, 'credit', l.credit) order by l.debit desc, l.id) from journal_lines l join fin_accounts a on a.id = l.account_id where l.entry_id = e.id) lines
      from journal_entries e order by e.entry_date desc, e.created_at desc limit 80`),
    q<{ id: string; name: string }>("select id, name from clients order by name"),
    fx(),
  ]);
  const balOf = new Map(bal.map((b) => [b.id, b]));
  const SOURCE: Record<string, string> = { invoice: "Invoice", payment: "Payment", bill: "Cost", bill_payment: "Cost paid", money_entry: "Earlier entry", transfer: "Transfer", manual: "Manual", opening: "Starting balances", reversal: "Reversal", share_payout: "Profit share" };
  return (
    <>
      <div className="flex flex-wrap gap-2"><EntryButton accounts={accts} clients={clients} /><OpeningButton accounts={accts} /></div>
      <Section title="Journal" action={<span className="text-[11px] text-zinc-500">latest 80 entries</span>}>
        {entries.length === 0 ? <Empty>Nothing posted yet.</Empty> : <ul className="divide-y divide-line">{entries.map((e) => (
          <li key={e.id} className={`py-2.5 text-sm ${e.reversed_by ? "opacity-50" : ""}`}>
            <div className="flex items-center gap-2"><span className="text-xs text-zinc-500">{String(e.entry_date).slice(0, 10)}</span><span className="chip bg-raised py-0 text-[10px] text-zinc-400">{SOURCE[e.source_kind] ?? e.source_kind}</span><span className="min-w-0 flex-1 truncate" dir="auto">{e.memo}</span>{e.reversed_by && <span className="text-[10px] text-zinc-500">reversed</span>}{!e.reversed_by && (e.source_kind === "manual" || e.source_kind === "opening") && <ReverseButton id={e.id} />}</div>
            <div className="mt-1 grid gap-0.5 pl-2 text-xs text-zinc-400">{(e.lines ?? []).map((l, i) => <div key={i} className="grid grid-cols-[1fr_90px_90px] gap-2"><span className={l.credit > 0 ? "pl-4" : ""}>{l.code} {l.name}</span><span className="text-right tabular-nums">{l.debit > 0 ? fmt2(Number(l.debit), e.currency) : ""}</span><span className="text-right tabular-nums">{l.credit > 0 ? fmt2(Number(l.credit), e.currency) : ""}</span></div>)}</div>
          </li>))}</ul>}
      </Section>
      <Section title="Chart of accounts">
        <div className="mb-3 rounded-2xl border border-dashed border-line p-3"><div className="label mb-2">Add an account</div><AccountForm /></div>
        <div className="space-y-3">{(["asset", "liability", "equity", "income", "expense"] as const).map((t) => (
          <details key={t} open={t === "asset"} className="rounded-xl border border-line p-3">
            <summary className="cursor-pointer text-sm font-medium capitalize">{t === "asset" ? "Assets" : t === "liability" ? "Liabilities" : t === "equity" ? "Equity" : t === "income" ? "Income" : "Expenses"}</summary>
            <div className="mt-2 space-y-2">{accts.filter((a) => a.type === t).map((a) => (
              <details key={a.id} className="rounded-lg bg-white/[.02] px-3 py-2"><summary className="flex cursor-pointer items-center justify-between text-sm"><span className={a.active ? "" : "text-zinc-600"}>{a.code} {a.name}{a.is_system && <span className="ml-2 text-[10px] text-zinc-600">built in</span>}</span><span className="tabular-nums text-zinc-400">{a.is_money ? fmt2(Number(balOf.get(a.id)?.native ?? 0), a.currency ?? "SAR") : fmt2(Number(balOf.get(a.id)?.base ?? 0) * (t === "asset" || t === "expense" ? 1 : -1))}</span></summary>
                <div className="mt-2"><AccountForm a={a} /></div></details>
            ))}</div>
          </details>
        ))}</div>
      </Section>
      <Section title="Exchange rates"><RatesForm rates={rates} /></Section>
    </>
  );
}

// ---------- Targets & shares (everyone; editing is Amir's) ----------
async function Targets({ me, sp }: { me: Awaited<ReturnType<typeof getMe>>; sp: { y?: string; q?: string } }) {
  const now = new Date();
  const year = Number(sp.y ?? now.getFullYear()), quarter = Number(sp.q ?? Math.floor(now.getMonth() / 3) + 1);
  const from = iso(new Date(year, (quarter - 1) * 3, 1)), to = iso(new Date(year, quarter * 3, 0));
  const [k, team, rates] = await Promise.all([one("select * from kpi_quarters where year = $1 and quarter = $2", [year, quarter]), members(), fx()]);
  const [pl, shares, wins] = await Promise.all([profitAndLoss({ from, to }),
    k ? q("select * from profit_shares where quarter_id = $1", [k.id]) : Promise.resolve([]),
    one<{ n: number }>(`select count(*)::int n from activities where kind = 'won' and created_at::date between $1 and $2`, [from, to])]);
  const cur = k?.currency ?? "SAR";
  const conv = (n: number) => n / (rates[cur] ?? 1);
  const revenue = conv(pl.revenue), profit = conv(pl.net);
  const shareOf = (id: string) => Number(shares.find((s) => s.member_id === id)?.pct ?? 0);
  const visible = isLead(me.role) ? team : team.filter((t) => t.user_id === me.user_id);
  const prev = quarter === 1 ? `y=${year - 1}&q=4` : `y=${year}&q=${quarter - 1}`, next = quarter === 4 ? `y=${year + 1}&q=1` : `y=${year}&q=${quarter + 1}`;
  return (
    <>
      <div className="flex items-center gap-2"><Link href={`/money?tab=targets&${prev}`} className="btn-ghost py-1.5 text-sm">Previous</Link><span className="px-2 font-semibold">Q{quarter} {year}</span><Link href={`/money?tab=targets&${next}`} className="btn-ghost py-1.5 text-sm">Next</Link></div>
      <div className="grid gap-3 md:grid-cols-3">
        <Goal label="Revenue" value={fmt(revenue, cur)} target={k ? fmt(Number(k.revenue_target), cur) : undefined} pct={k ? revenue / Number(k.revenue_target || 1) : 0} />
        <Goal label="Net profit" value={fmt(profit, cur)} target={k ? fmt(Number(k.profit_target), cur) : undefined} pct={k ? profit / Number(k.profit_target || 1) : 0} />
        <Goal label="Deals won" value={String(wins?.n ?? 0)} target={k ? String(k.deals_target) : undefined} pct={k ? (wins?.n ?? 0) / (k.deals_target || 1) : 0} />
      </div>
      <Section title={isLead(me.role) ? "Profit share" : "Your profit share"}>
        {visible.length === 0 ? <Empty>No team yet.</Empty> : <div className="space-y-3">{visible.map((t) => {
          const pct = shareOf(t.user_id);
          return <div key={t.user_id} className="flex items-center gap-3"><Avatar name={t.full_name} color={t.color} id={t.user_id} v={t.avatar_v} /><div className="flex-1"><div className="flex justify-between text-sm"><span>{t.full_name}</span><span className="tabular-nums">{pct}% · {fmt(Math.max(0, profit) * pct / 100, cur)}</span></div><Bar value={pct} max={100} color={t.color} /></div></div>;
        })}<p className="text-[11px] text-zinc-500">Profit comes straight from the books: invoices sent minus costs, for this quarter. Amounts are estimates until the quarter closes and Amir pays them out.</p></div>}
      </Section>
      {me.role === "owner" && (
        <Section title="Set targets and shares">
          <form action={saveQuarter} className="grid gap-3 md:grid-cols-4">
            <input type="hidden" name="year" value={year} /><input type="hidden" name="quarter" value={quarter} />
            <div><label className="label">Currency</label><select name="currency" defaultValue={cur} className="input"><option>SAR</option><option>EGP</option><option>USD</option></select></div>
            <div><label className="label">Revenue target</label><input name="revenue_target" type="number" defaultValue={k?.revenue_target ?? ""} className="input" /></div>
            <div><label className="label">Profit target</label><input name="profit_target" type="number" defaultValue={k?.profit_target ?? ""} className="input" /></div>
            <div><label className="label">Deals target</label><input name="deals_target" type="number" defaultValue={k?.deals_target ?? ""} className="input" /></div>
            {team.map((t) => <div key={t.user_id}><label className="label">{t.full_name} %</label><input name={`share_${t.user_id}`} type="number" step="0.5" min="0" max="100" defaultValue={shareOf(t.user_id) || ""} className="input" /></div>)}
            <div className="md:col-span-4"><label className="label">Notes</label><input name="notes" defaultValue={k?.notes ?? ""} className="input" placeholder="e.g. shares paid out at quarter end after expenses" /></div>
            <button className="btn-primary md:col-span-4">Save quarter</button>
          </form>
        </Section>
      )}
    </>
  );
}
function Goal({ label, value, target, pct = 0 }: { label: string; value: string; target?: string; pct?: number }) {
  return <div className="card p-4"><div className="text-xs text-zinc-400">{label}</div><div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>{target && <><div className="mb-1 mt-1 text-[11px] text-zinc-500">Target {target}</div><Bar value={Math.max(0, pct)} max={1} /></>}</div>;
}
