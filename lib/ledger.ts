import crypto from "node:crypto";
import { pool, q, one } from "@/lib/db";
import { totals, type Doc } from "@/lib/docs";

/**
 * Standouta's books, kept as double entry. Invoices, client payments, bills, bill payments, transfers and the older
 * "money in / out" entries are posted here automatically; a change re-posts (the old entry is reversed, never edited).
 * Reports read only journal lines, so every number traces back to a source document.
 */
export type Account = { id: string; code: string; name: string; name_ar: string | null; type: "asset" | "liability" | "equity" | "income" | "expense"; subtype: string | null; currency: string | null; is_money: boolean; is_system: boolean; active: boolean };
type Line = { account: string; debit?: number; credit?: number; native?: number; client_id?: string | null; project_id?: string | null; memo?: string | null };

const r2 = (n: number) => Math.round(n * 100) / 100;
export const hashOf = (v: unknown) => crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 24);

export async function fx(): Promise<Record<string, number>> {
  const r = await one<{ value: Record<string, number> }>("select value from settings where key = 'fx_to_sar'");
  return { SAR: 1, ...(r?.value ?? {}) };
}
export const toBase = (amount: number, currency: string, rates: Record<string, number>) => r2(amount * (rates[currency] ?? 1));

let cache: { at: number; map: Map<string, Account> } | null = null;
export async function accounts(fresh = false) {
  if (!fresh && cache && Date.now() - cache.at < 30_000) return cache.map;
  const rows = await q<Account>("select * from fin_accounts order by code");
  cache = { at: Date.now(), map: new Map(rows.map((a) => [a.code, a])) };
  return cache.map;
}
export async function account(code: string) {
  const a = (await accounts()).get(code);
  if (!a) throw new Error(`Account ${code} is missing from the chart of accounts.`);
  return a.id;
}
/** The money account to use for a currency when nobody picked one. */
export async function defaultMoneyAccount(currency: string) {
  const list = [...(await accounts()).values()].filter((a) => a.is_money && a.active);
  return (list.find((a) => a.currency === currency && /bank/i.test(a.name)) ?? list.find((a) => a.currency === currency) ?? list[0])?.id;
}

/** Posts one balanced entry. Throws if debits and credits differ. */
export async function post(e: { date: string; memo: string; kind: string; source_id?: string | null; hash?: string | null; currency: string; client_id?: string | null; project_id?: string | null; by?: string | null; lines: Line[] }, rates?: Record<string, number>) {
  const lines = e.lines.map((l) => ({ ...l, debit: r2(l.debit ?? 0), credit: r2(l.credit ?? 0) })).filter((l) => l.debit || l.credit);
  const d = r2(lines.reduce((a, l) => a + l.debit, 0)), c = r2(lines.reduce((a, l) => a + l.credit, 0));
  if (!lines.length) return null;
  if (Math.abs(d - c) > 0.005) throw new Error(`Entry "${e.memo}" doesn't balance (${d} vs ${c}).`);
  const rate = (rates ?? (await fx()))[e.currency] ?? 1;
  const cx = await pool.connect();
  try {
    await cx.query("begin");
    const r = await cx.query<{ id: string }>(`insert into hq.journal_entries (entry_date, memo, source_kind, source_id, source_hash, currency, fx_rate, client_id, project_id, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`, [e.date, e.memo.slice(0, 300), e.kind, e.source_id ?? null, e.hash ?? null, e.currency, rate, e.client_id ?? null, e.project_id ?? null, e.by ?? null]);
    for (const l of lines)
      await cx.query(`insert into hq.journal_lines (entry_id, account_id, debit, credit, base_debit, base_credit, client_id, project_id, memo, native) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [r.rows[0].id, l.account, l.debit, l.credit, r2(l.debit * rate), r2(l.credit * rate), l.client_id ?? e.client_id ?? null, l.project_id ?? e.project_id ?? null, l.memo ?? null, l.native ?? null]);
    await cx.query("commit");
    return r.rows[0].id;
  } catch (err) { await cx.query("rollback"); throw err; } finally { cx.release(); }
}

/** Cancels an entry by posting its mirror image; the original stays for the record. */
export async function reverse(entryId: string, why: string, by?: string | null) {
  const e = await one<{ id: string; entry_date: string; memo: string; currency: string; fx_rate: string; client_id: string | null; project_id: string | null; reversed_by: string | null }>("select * from journal_entries where id = $1", [entryId]);
  if (!e || e.reversed_by) return;
  const lines = await q<{ account_id: string; debit: string; credit: string; base_debit: string; base_credit: string; client_id: string | null; project_id: string | null; memo: string | null; native: string | null }>("select * from journal_lines where entry_id = $1", [entryId]);
  const cx = await pool.connect();
  try {
    await cx.query("begin");
    const r = await cx.query<{ id: string }>(`insert into hq.journal_entries (entry_date, memo, source_kind, currency, fx_rate, client_id, project_id, reverses, created_by)
      values (greatest(current_date, $1::date), $2, 'reversal', $3, $4, $5, $6, $7, $8) returning id`, [e.entry_date, `Reversal: ${e.memo} (${why})`.slice(0, 300), e.currency, e.fx_rate, e.client_id, e.project_id, e.id, by ?? null]);
    for (const l of lines)
      await cx.query(`insert into hq.journal_lines (entry_id, account_id, debit, credit, base_debit, base_credit, client_id, project_id, memo, native) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [r.rows[0].id, l.account_id, l.credit, l.debit, l.base_credit, l.base_debit, l.client_id, l.project_id, l.memo, l.native == null ? null : -Number(l.native)]);
    await cx.query("update hq.journal_entries set reversed_by = $2 where id = $1", [e.id, r.rows[0].id]);
    await cx.query("commit");
  } catch (err) { await cx.query("rollback"); throw err; } finally { cx.release(); }
}

/** Makes the live entry for a source match what it should be now: post, re-post or reverse. */
async function reconcile(kind: string, sourceId: string, want: Parameters<typeof post>[0] | null, rates: Record<string, number>) {
  const live = await one<{ id: string; source_hash: string | null }>("select id, source_hash from journal_entries where source_kind = $1 and source_id = $2 and reversed_by is null", [kind, sourceId]);
  if (live && want && live.source_hash === want.hash) return "same";
  if (live) await reverse(live.id, want ? "changed" : "cancelled");
  if (want) { await post(want, rates); return live ? "reposted" : "posted"; }
  return live ? "reversed" : "none";
}

const POSTED_INVOICE = ["sent", "viewed", "partial", "paid", "accepted"];

/** Brings the books up to date with invoices, payments, bills, transfers and older money entries. Safe to run any time. */
export async function syncLedger() {
  const rates = await fx();
  const AR = await account("1100"), VAT_OUT = await account("2100"), REV = await account("4000"), VAT_IN = await account("1200"), AP = await account("2000");
  const OTHER_IN = await account("4900"), OTHER_OUT = await account("5900"), CAPITAL = await account("3000"), DRAW = await account("3100"), SHARE = await account("5350");
  const stats: Record<string, number> = {};
  const bump = (k: string) => { stats[k] = (stats[k] ?? 0) + 1; };

  // Invoices: what the client owes, from the day it was issued. Voided or back-to-draft invoices are reversed.
  const invs = await q<Doc & { id: string; sent_at: string | null }>(`select * from docs d where kind = 'invoice' and not is_template
    and (status = any($1) or exists (select 1 from journal_entries j where j.source_kind = 'invoice' and j.source_id = d.id and j.reversed_by is null))`, [POSTED_INVOICE]);
  for (const d of invs) {
    let want: Parameters<typeof post>[0] | null = null;
    if (POSTED_INVOICE.includes(d.status)) {
      const t = totals(d);
      const net = r2(t.total - t.vat);
      if (t.total > 0) want = {
        date: String(d.issue_date ?? d.sent_at ?? new Date().toISOString()).slice(0, 10), memo: `Invoice ${d.number}: ${d.title}`, kind: "invoice", source_id: d.id,
        hash: hashOf([t.total, t.vat, d.currency, d.client_id, d.project_id, String(d.issue_date).slice(0, 10)]), currency: d.currency, client_id: d.client_id, project_id: d.project_id,
        lines: [{ account: AR, debit: t.total }, { account: REV, credit: net }, { account: VAT_OUT, credit: r2(t.vat) }],
      };
    }
    bump(`invoice:${await reconcile("invoice", d.id, want, rates)}`);
  }

  // Client payments: money in, client balance down.
  const pays = await q<{ id: string; amount: string; paid_on: string; method: string | null; account_id: string | null; currency: string; number: string; client_id: string | null; project_id: string | null }>(
    `select p.id, p.amount, p.paid_on, p.method, p.account_id, d.currency, d.number, d.client_id, d.project_id from payments p join docs d on d.id = p.doc_id`);
  for (const p of pays) {
    const acct = p.account_id ?? await defaultMoneyAccount(p.currency);
    if (!acct) continue;
    const amt = Number(p.amount);
    bump(`payment:${await reconcile("payment", p.id, {
      date: String(p.paid_on).slice(0, 10), memo: `Payment for ${p.number}${p.method ? ` by ${p.method}` : ""}`, kind: "payment", source_id: p.id, hash: hashOf([amt, acct, String(p.paid_on).slice(0, 10)]),
      currency: p.currency, client_id: p.client_id, project_id: p.project_id, lines: [{ account: acct, debit: amt }, { account: AR, credit: amt }],
    }, rates)}`);
  }

  // Bills: the cost on its date; the payment when it's paid.
  const bills = await q<{ id: string; bill_date: string; description: string; account_id: string; currency: string; amount: string; vat: string; client_id: string | null; project_id: string | null; paid_on: string | null; paid_from: string | null; vendor: string | null }>(
    "select b.*, v.name vendor from bills b left join vendors v on v.id = b.vendor_id");
  for (const b of bills) {
    const amt = Number(b.amount), vat = Number(b.vat), total = r2(amt + vat);
    const label = `${b.vendor ? `${b.vendor}: ` : ""}${b.description}`;
    bump(`bill:${await reconcile("bill", b.id, {
      date: String(b.bill_date).slice(0, 10), memo: label, kind: "bill", source_id: b.id, hash: hashOf([amt, vat, b.account_id, b.currency, b.client_id, b.project_id, String(b.bill_date).slice(0, 10)]),
      currency: b.currency, client_id: b.client_id, project_id: b.project_id, lines: [{ account: b.account_id, debit: amt }, { account: VAT_IN, debit: vat }, { account: AP, credit: total }],
    }, rates)}`);
    const from = b.paid_from ?? (b.paid_on ? await defaultMoneyAccount(b.currency) : null);
    bump(`bill_payment:${await reconcile("bill_payment", b.id, b.paid_on && from ? {
      date: String(b.paid_on).slice(0, 10), memo: `Paid ${label}`, kind: "bill_payment", source_id: b.id, hash: hashOf([total, from, String(b.paid_on).slice(0, 10)]),
      currency: b.currency, client_id: b.client_id, project_id: b.project_id, lines: [{ account: AP, debit: total }, { account: from, credit: total }],
    } : null, rates)}`);
  }

  // Transfers, capital, drawings and profit-share payouts.
  const tr = await q<{ id: string; kind: string; moved_on: string; from_account: string | null; to_account: string | null; amount: string; received: string | null; note: string | null; member: string | null; from_cur: string | null; to_cur: string | null }>(
    `select t.*, m.full_name member, fa.currency from_cur, ta.currency to_cur from transfers t left join members m on m.user_id = t.member_id
     left join fin_accounts fa on fa.id = t.from_account left join fin_accounts ta on ta.id = t.to_account`);
  for (const t of tr) {
    const amt = Number(t.amount), date = String(t.moved_on).slice(0, 10), hash = hashOf([t.kind, amt, t.received, t.from_account, t.to_account, date]);
    let want: Parameters<typeof post>[0] | null = null;
    if (t.kind === "capital" && t.to_account) want = { date, memo: t.note ?? "Owner capital", kind: "transfer", source_id: t.id, hash, currency: t.to_cur ?? "SAR", lines: [{ account: t.to_account, debit: amt }, { account: CAPITAL, credit: amt }] };
    else if (t.kind === "drawing" && t.from_account) want = { date, memo: t.note ?? "Owner drawing", kind: "transfer", source_id: t.id, hash, currency: t.from_cur ?? "SAR", lines: [{ account: DRAW, debit: amt }, { account: t.from_account, credit: amt }] };
    else if (t.kind === "share_payout" && t.from_account) want = { date, memo: `Profit share${t.member ? ` to ${t.member}` : ""}${t.note ? `: ${t.note}` : ""}`, kind: "transfer", source_id: t.id, hash, currency: t.from_cur ?? "SAR", lines: [{ account: SHARE, debit: amt }, { account: t.from_account, credit: amt }] };
    else if (t.kind === "transfer" && t.from_account && t.to_account) {
      // Across currencies, post in SAR so both sides balance; the rate difference goes to currency gains and losses.
      if ((t.from_cur ?? "SAR") === (t.to_cur ?? "SAR")) want = { date, memo: t.note ?? "Transfer", kind: "transfer", source_id: t.id, hash, currency: t.from_cur ?? "SAR", lines: [{ account: t.to_account, debit: amt }, { account: t.from_account, credit: amt }] };
      else {
        const out = toBase(amt, t.from_cur ?? "SAR", rates), inn = toBase(Number(t.received ?? 0) || amt * (rates[t.from_cur ?? "SAR"] ?? 1) / (rates[t.to_cur ?? "SAR"] ?? 1), t.to_cur ?? "SAR", rates);
        const diff = r2(inn - out);
        want = { date, memo: t.note ?? "Currency transfer", kind: "transfer", source_id: t.id, hash, currency: "SAR",
          lines: [{ account: t.to_account, debit: inn, native: Number(t.received ?? 0) || r2(amt * (rates[t.from_cur ?? "SAR"] ?? 1) / (rates[t.to_cur ?? "SAR"] ?? 1)) }, { account: t.from_account, credit: out, native: -amt }, diff > 0 ? { account: await account("4950"), credit: diff } : { account: await account("4950"), debit: -diff }] };
      }
    }
    bump(`transfer:${await reconcile("transfer", t.id, want, rates)}`);
  }

  // Older "money in / money out" lines that aren't client payments.
  const old = await q<{ id: string; kind: string; amount: string; currency: string; occurred_on: string; project_id: string | null; note: string | null }>(
    "select m.* from money_entries m where not exists (select 1 from payments p where p.money_entry_id = m.id)");
  for (const m of old) {
    const amt = Number(m.amount), cash = await defaultMoneyAccount(m.currency);
    if (!cash) continue;
    const lines = m.kind === "revenue" ? [{ account: cash, debit: amt }, { account: OTHER_IN, credit: amt }] : [{ account: OTHER_OUT, debit: amt }, { account: cash, credit: amt }];
    bump(`money_entry:${await reconcile("money_entry", m.id, { date: String(m.occurred_on).slice(0, 10), memo: m.note ?? (m.kind === "revenue" ? "Money in" : "Money out"), kind: "money_entry", source_id: m.id, hash: hashOf([amt, m.kind, m.currency, String(m.occurred_on).slice(0, 10)]), currency: m.currency, project_id: m.project_id, lines }, rates)}`);
  }

  // Sources that no longer exist (a deleted bill or transfer): reverse what was posted for them.
  const orphans = await q<{ id: string }>(`select j.id from journal_entries j where j.reversed_by is null and j.source_id is not null and (
      (j.source_kind in ('bill','bill_payment') and not exists (select 1 from bills b where b.id = j.source_id))
   or (j.source_kind = 'transfer' and not exists (select 1 from transfers t where t.id = j.source_id))
   or (j.source_kind = 'payment' and not exists (select 1 from payments p where p.id = j.source_id))
   or (j.source_kind = 'money_entry' and not exists (select 1 from money_entries m where m.id = j.source_id)))`);
  for (const o of orphans) { await reverse(o.id, "source removed"); bump("orphan:reversed"); }
  return stats;
}

// ---------- Reports (all in SAR, the base currency) ----------
export type Period = { from: string; to: string };

export async function balances(asOf: string) {
  return q<{ id: string; code: string; name: string; type: Account["type"]; subtype: string | null; currency: string | null; is_money: boolean; base: string; native: string }>(`
    select a.id, a.code, a.name, a.type, a.subtype, a.currency, a.is_money,
      coalesce(sum(l.base_debit - l.base_credit), 0) base, coalesce(sum(coalesce(l.native, l.debit - l.credit)), 0) native
    from fin_accounts a left join journal_lines l on l.account_id = a.id and exists (select 1 from journal_entries e where e.id = l.entry_id and e.entry_date <= $1)
    group by a.id order by a.code`, [asOf]);
}

export async function profitAndLoss(p: Period) {
  const rows = await q<{ id: string; code: string; name: string; type: "income" | "expense"; subtype: string | null; amount: string }>(`
    select a.id, a.code, a.name, a.type, a.subtype, coalesce(sum(case when a.type = 'income' then l.base_credit - l.base_debit else l.base_debit - l.base_credit end), 0) amount
    from fin_accounts a join journal_lines l on l.account_id = a.id join journal_entries e on e.id = l.entry_id and e.entry_date between $1 and $2
    where a.type in ('income','expense') group by a.id order by a.code`, [p.from, p.to]);
  const sum = (f: (r: (typeof rows)[number]) => boolean) => r2(rows.filter(f).reduce((a, r) => a + Number(r.amount), 0));
  const revenue = sum((r) => r.type === "income" && r.subtype !== "fx" && r.subtype !== "other");
  const otherIncome = sum((r) => r.type === "income" && (r.subtype === "fx" || r.subtype === "other"));
  const direct = sum((r) => r.type === "expense" && r.subtype === "direct");
  const operating = sum((r) => r.type === "expense" && r.subtype !== "direct");
  return { rows: rows.map((r) => ({ ...r, amount: Number(r.amount) })), revenue, direct, gross: r2(revenue - direct), operating, otherIncome, net: r2(revenue - direct - operating + otherIncome) };
}

export async function monthly(months = 12) {
  return q<{ month: string; income: number; expense: number }>(`
    with m as (select generate_series(date_trunc('month', current_date) - make_interval(months => $1::int - 1), date_trunc('month', current_date), interval '1 month')::date as month)
    select to_char(m.month, 'YYYY-MM') as month,
      coalesce((select sum(l.base_credit - l.base_debit) from journal_lines l join journal_entries e on e.id = l.entry_id join fin_accounts a on a.id = l.account_id
        where a.type = 'income' and date_trunc('month', e.entry_date) = m.month), 0)::float income,
      coalesce((select sum(l.base_debit - l.base_credit) from journal_lines l join journal_entries e on e.id = l.entry_id join fin_accounts a on a.id = l.account_id
        where a.type = 'expense' and date_trunc('month', e.entry_date) = m.month), 0)::float expense
    from m order by m.month`, [months]);
}

/** What each client owes, split by how late it is. */
export async function receivables() {
  return q<{ client_id: string; client: string; currency: string; open: number; current: number; d30: number; d60: number; d90: number; over90: number; invoices: number }>(`
    with inv as (
      select d.id, d.client_id, d.currency, d.due_date,
        (select coalesce(sum(l.debit), 0) from journal_lines l join journal_entries e on e.id = l.entry_id where e.source_kind = 'invoice' and e.source_id = d.id and e.reversed_by is null and l.account_id = (select id from fin_accounts where code = '1100')) total,
        (select coalesce(sum(p.amount), 0) from payments p where p.doc_id = d.id) paid
      from docs d where d.kind = 'invoice' and not d.is_template and d.status in ('sent','viewed','partial','accepted'))
    select inv.client_id, c.name client, inv.currency, count(*)::int invoices,
      sum(total - paid)::float open,
      sum(case when coalesce(current_date - due_date, 0) <= 0 then total - paid else 0 end)::float current,
      sum(case when current_date - due_date between 1 and 30 then total - paid else 0 end)::float d30,
      sum(case when current_date - due_date between 31 and 60 then total - paid else 0 end)::float d60,
      sum(case when current_date - due_date between 61 and 90 then total - paid else 0 end)::float d90,
      sum(case when current_date - due_date > 90 then total - paid else 0 end)::float over90
    from inv join clients c on c.id = inv.client_id where total - paid > 0.009
    group by inv.client_id, c.name, inv.currency order by open desc`);
}

/** VAT collected and VAT paid for a period, per currency (Saudi 15%, Egypt 14%, UAE 5%). */
export async function vatReport(p: Period) {
  return q<{ currency: string; collected: number; paid: number; base_collected: number; base_paid: number }>(`
    select e.currency,
      coalesce(sum(case when a.code = '2100' then l.credit - l.debit end), 0)::float collected,
      coalesce(sum(case when a.code = '1200' then l.debit - l.credit end), 0)::float paid,
      coalesce(sum(case when a.code = '2100' then l.base_credit - l.base_debit end), 0)::float base_collected,
      coalesce(sum(case when a.code = '1200' then l.base_debit - l.base_credit end), 0)::float base_paid
    from journal_lines l join journal_entries e on e.id = l.entry_id join fin_accounts a on a.id = l.account_id
    where a.code in ('1200','2100') and e.entry_date between $1 and $2 group by e.currency order by e.currency`, [p.from, p.to]);
}

/** Revenue and direct costs per client, for the period. */
export async function clientProfit(p: Period) {
  return q<{ client_id: string; client: string; revenue: number; costs: number; profit: number }>(`
    select c.id client_id, c.name client,
      coalesce(sum(case when a.type = 'income' then l.base_credit - l.base_debit end), 0)::float revenue,
      coalesce(sum(case when a.type = 'expense' then l.base_debit - l.base_credit end), 0)::float costs,
      (coalesce(sum(case when a.type = 'income' then l.base_credit - l.base_debit end), 0) - coalesce(sum(case when a.type = 'expense' then l.base_debit - l.base_credit end), 0))::float profit
    from journal_lines l join journal_entries e on e.id = l.entry_id join fin_accounts a on a.id = l.account_id join clients c on c.id = l.client_id
    where a.type in ('income','expense') and e.entry_date between $1 and $2 group by c.id, c.name order by revenue desc`, [p.from, p.to]);
}

/** A client's statement of account: every sent invoice and payment with a running balance, per currency. Read from the documents, so it's right even before the books update. */
export async function clientStatement(clientId: string) {
  const invs = await q<Doc & { id: string; number: string; title: string; public_token: string | null; issue_date: string; due_date: string | null; paid_amount: string }>(
    "select * from docs where client_id = $1 and kind = 'invoice' and not is_template and status in ('sent','viewed','partial','paid','accepted') order by issue_date, created_at", [clientId]);
  const pays = await q<{ paid_on: string; amount: string; method: string | null; doc_id: string; number: string; currency: string; token: string | null }>(
    "select p.paid_on, p.amount, p.method, d.id doc_id, d.number, d.currency, d.public_token token from payments p join docs d on d.id = p.doc_id where d.client_id = $1 and d.status <> 'void' order by p.paid_on, p.created_at", [clientId]);
  type L = { date: string; kind: "invoice" | "payment"; ref: string; title: string; doc_id: string; currency: string; amount: number; due_date: string | null; token: string | null; balance?: number };
  const rows: L[] = [
    ...invs.map((d) => ({ date: String(d.issue_date).slice(0, 10), kind: "invoice" as const, ref: d.number, title: d.title, doc_id: d.id, currency: d.currency, amount: r2(totals(d).total), due_date: d.due_date ? String(d.due_date).slice(0, 10) : null, token: d.public_token })),
    ...pays.map((p) => ({ date: String(p.paid_on).slice(0, 10), kind: "payment" as const, ref: p.number, title: p.method ?? "Payment", doc_id: p.doc_id, currency: p.currency, amount: -Number(p.amount), due_date: null, token: p.token })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.kind === "invoice" ? -1 : 1));
  const run: Record<string, number> = {};
  const lines = rows.map((r) => { run[r.currency] = r2((run[r.currency] ?? 0) + r.amount); return { ...r, balance: run[r.currency] }; });
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
  const overdue: Record<string, number> = {};
  for (const d of invs) {
    const left = r2(totals(d).total - Number(d.paid_amount || 0));
    if (left > 0.009 && d.due_date && String(d.due_date).slice(0, 10) < today && d.status !== "paid") overdue[d.currency] = r2((overdue[d.currency] ?? 0) + left);
  }
  return { lines, balance: run, overdue };
}
