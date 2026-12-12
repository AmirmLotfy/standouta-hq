"use server";
import { revalidatePath } from "next/cache";
import { getMe, isLead } from "@/lib/me";
import { q, one } from "@/lib/db";
import { syncLedger, post, reverse, account, accounts } from "@/lib/ledger";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
const ok = <T,>(data: T): Result<T> => ({ ok: true, data });
const fail = (e: unknown): Result<never> => ({ ok: false, error: e instanceof Error ? e.message : String(e) });
const str = (v: unknown, max = 500) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const UUID = /^[0-9a-f-]{36}$/i;
const id_ = (v: unknown) => (typeof v === "string" && UUID.test(v) ? v : null);
const date_ = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const CURRENCIES = ["SAR", "EGP", "USD", "AED"];
const money = (v: unknown) => Math.round((Number(v) || 0) * 100) / 100;
const done = () => { revalidatePath("/money"); revalidatePath("/clients", "layout"); };

async function lead() { const me = await getMe(); if (!isLead(me.role)) throw new Error("Only Amir or Nouran handle finance."); return me; }
async function owner() { const me = await getMe(); if (me.role !== "owner") throw new Error("Only Amir changes the books directly."); return me; }
async function moneyAccountFor(acct: string | null, currency: string) {
  if (!acct) return null;
  const a = await one<{ currency: string | null; is_money: boolean }>("select currency, is_money from fin_accounts where id = $1", [acct]);
  if (!a?.is_money) throw new Error("Pick a bank or cash account.");
  if (a.currency && a.currency !== currency) throw new Error(`That account holds ${a.currency}. Pick one that holds ${currency}, or record a transfer between currencies.`);
  return acct;
}

export async function syncNow(): Promise<Result<Record<string, number>>> {
  try { await lead(); const s = await syncLedger(); done(); return ok(s); } catch (e) { return fail(e); }
}

// ---------- Bills (money out) ----------
export type BillInput = { bill_date: string; due_date?: string | null; vendor?: string | null; description: string; account_id: string; currency: string; amount: number; vat?: number; vat_pct?: number | null;
  client_id?: string | null; project_id?: string | null; billable?: boolean; paid?: boolean; paid_on?: string | null; paid_from?: string | null; repeat_monthly?: boolean; reference?: string | null; receipt_url?: string | null };

export async function saveBill(b: BillInput, id?: string | null): Promise<Result<string>> {
  try {
    const me = await lead();
    const description = str(b.description, 300);
    if (!description) throw new Error("Say what it was for.");
    const amount = money(b.amount);
    if (!(amount > 0)) throw new Error("Enter the amount.");
    const currency = CURRENCIES.includes(b.currency) ? b.currency : "SAR";
    const acct = await one<{ type: string }>("select type from fin_accounts where id = $1", [id_(b.account_id)]);
    if (!acct || acct.type !== "expense") throw new Error("Pick what kind of cost this is.");
    const vat = b.vat_pct ? money(amount * Number(b.vat_pct) / 100) : money(b.vat ?? 0);
    const paidOn = b.paid ? date_(b.paid_on) ?? date_(b.bill_date) ?? new Date().toISOString().slice(0, 10) : null;
    const paidFrom = paidOn ? await moneyAccountFor(id_(b.paid_from), currency) : null;
    let vendor: string | null = null;
    const vname = str(b.vendor, 120);
    if (vname) vendor = (await one<{ id: string }>("insert into vendors (name, default_account_id) values ($1,$2) on conflict (name) do update set default_account_id = coalesce(vendors.default_account_id, excluded.default_account_id) returning id", [vname, b.account_id]))!.id;
    const receipt = str(b.receipt_url, 500);
    if (receipt && !/^https:\/\//i.test(receipt)) throw new Error("A receipt link should start with https://");
    const args = [date_(b.bill_date) ?? new Date().toISOString().slice(0, 10), date_(b.due_date), vendor, description, b.account_id, currency, amount, vat, id_(b.client_id), id_(b.project_id), !!b.billable, paidOn, paidFrom, !!b.repeat_monthly, str(b.reference, 120), receipt];
    let billId = id_(id);
    if (billId) await q(`update bills set bill_date=$2, due_date=$3, vendor_id=$4, description=$5, account_id=$6, currency=$7, amount=$8, vat=$9, client_id=$10, project_id=$11, billable=$12, paid_on=$13, paid_from=$14, repeat_monthly=$15, reference=$16, receipt_url=$17 where id=$1`, [billId, ...args]);
    else billId = (await one<{ id: string }>(`insert into bills (bill_date, due_date, vendor_id, description, account_id, currency, amount, vat, client_id, project_id, billable, paid_on, paid_from, repeat_monthly, reference, receipt_url, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id`, [...args, me.user_id]))!.id;
    await syncLedger();
    done();
    return ok(billId!);
  } catch (e) { return fail(e); }
}
export async function payBill(id: string, paidOn: string, from: string | null): Promise<Result> {
  try {
    await lead();
    const b = await one<{ currency: string }>("select currency from bills where id = $1", [id]);
    if (!b) throw new Error("Bill not found.");
    await q("update bills set paid_on = $2, paid_from = $3 where id = $1", [id, date_(paidOn) ?? new Date().toISOString().slice(0, 10), await moneyAccountFor(id_(from), b.currency)]);
    await syncLedger(); done(); return ok(undefined);
  } catch (e) { return fail(e); }
}
export async function deleteBill(id: string): Promise<Result> {
  try { await lead(); await q("delete from bills where id = $1", [id]); await syncLedger(); done(); return ok(undefined); } catch (e) { return fail(e); }
}

// ---------- Transfers, capital, drawings, profit-share payouts (Amir) ----------
export async function saveTransfer(t: { kind: "transfer" | "capital" | "drawing" | "share_payout"; moved_on: string; from_account?: string | null; to_account?: string | null; amount: number; received?: number | null; member_id?: string | null; note?: string | null }): Promise<Result> {
  try {
    const me = await owner();
    if (!["transfer", "capital", "drawing", "share_payout"].includes(t.kind)) throw new Error("Unknown kind");
    const amount = money(t.amount);
    if (!(amount > 0)) throw new Error("Enter the amount.");
    const from = id_(t.from_account), to = id_(t.to_account);
    if (t.kind !== "capital" && !from) throw new Error("Pick the account the money left.");
    if ((t.kind === "transfer" || t.kind === "capital") && !to) throw new Error("Pick the account the money went into.");
    if (t.kind === "transfer" && from === to) throw new Error("Pick two different accounts.");
    await q(`insert into transfers (kind, moved_on, from_account, to_account, amount, received, member_id, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [t.kind, date_(t.moved_on) ?? new Date().toISOString().slice(0, 10), t.kind === "capital" ? null : from, t.kind === "drawing" || t.kind === "share_payout" ? null : to, amount, t.received ? money(t.received) : null, str(t.member_id, 80), str(t.note, 300), me.user_id]);
    await syncLedger(); done(); return ok(undefined);
  } catch (e) { return fail(e); }
}
export async function deleteTransfer(id: string): Promise<Result> {
  try { await owner(); await q("delete from transfers where id = $1", [id]); await syncLedger(); done(); return ok(undefined); } catch (e) { return fail(e); }
}

// ---------- Chart of accounts and manual entries (Amir) ----------
export async function saveAccount(a: { id?: string | null; code: string; name: string; name_ar?: string | null; type: string; subtype?: string | null; currency?: string | null; is_money?: boolean; active?: boolean }): Promise<Result> {
  try {
    await owner();
    const code = str(a.code, 10), name = str(a.name, 120);
    if (!code || !/^\d{3,6}$/.test(code)) throw new Error("Use a number code, like 1040.");
    if (!name) throw new Error("Name the account.");
    if (!["asset", "liability", "equity", "income", "expense"].includes(a.type)) throw new Error("Pick a type.");
    const isMoney = a.type === "asset" && !!a.is_money;
    const cur = isMoney ? (CURRENCIES.includes(a.currency ?? "") ? a.currency : "SAR") : null;
    if (id_(a.id)) {
      const cur0 = await one<{ is_system: boolean; type: string }>("select is_system, type from fin_accounts where id = $1", [a.id]);
      if (!cur0) throw new Error("Account not found.");
      const used = await one("select 1 from journal_lines where account_id = $1 limit 1", [a.id]);
      if (used && cur0.type !== a.type) throw new Error("This account already has entries, so its type can't change.");
      await q(`update fin_accounts set code=$2, name=$3, name_ar=$4, type = case when is_system then type else $5 end, subtype = case when is_system then subtype else $6 end,
               currency = case when $8 then $7 else currency end, is_money = case when is_system then is_money else $8 end, active=$9 where id=$1`,
        [a.id, code, name, str(a.name_ar, 120), a.type, isMoney ? "money" : str(a.subtype, 30), cur, isMoney, a.active !== false]);
    } else {
      await q("insert into fin_accounts (code, name, name_ar, type, subtype, currency, is_money) values ($1,$2,$3,$4,$5,$6,$7)",
        [code, name, str(a.name_ar, 120), a.type, isMoney ? "money" : a.type === "expense" ? (a.subtype === "direct" ? "direct" : "operating") : str(a.subtype, 30), cur, isMoney]);
    }
    await accounts(true); done(); return ok(undefined);
  } catch (e) { return fail(/duplicate key/.test(String(e)) ? new Error("That code is already used.") : e); }
}

export async function manualEntry(e: { date: string; memo: string; currency: string; lines: { account_id: string; debit?: number; credit?: number; client_id?: string | null; memo?: string | null }[] }): Promise<Result> {
  try {
    const me = await owner();
    const memo = str(e.memo, 300);
    if (!memo) throw new Error("Describe the entry.");
    const lines = e.lines.filter((l) => id_(l.account_id) && (money(l.debit) || money(l.credit))).map((l) => ({ account: l.account_id, debit: money(l.debit), credit: money(l.credit), client_id: id_(l.client_id), memo: str(l.memo, 200) }));
    if (lines.length < 2) throw new Error("An entry needs at least two lines.");
    await post({ date: date_(e.date) ?? new Date().toISOString().slice(0, 10), memo, kind: "manual", currency: CURRENCIES.includes(e.currency) ? e.currency : "SAR", by: me.user_id, lines });
    done(); return ok(undefined);
  } catch (e) { return fail(e); }
}
export async function reverseManual(entryId: string): Promise<Result> {
  try {
    const me = await owner();
    const e = await one<{ source_kind: string }>("select source_kind from journal_entries where id = $1", [entryId]);
    if (!e) throw new Error("Entry not found.");
    if (e.source_kind !== "manual" && e.source_kind !== "opening") throw new Error("This entry comes from a document. Change the document instead and the books follow.");
    await reverse(entryId, "reversed by Amir", me.user_id); done(); return ok(undefined);
  } catch (e) { return fail(e); }
}

/** Opening balances when starting the books: each account's balance on a date, balanced against owner capital. */
export async function openingBalances(date: string, items: { account_id: string; amount: number }[]): Promise<Result> {
  try {
    const me = await owner();
    const cap = await account("3000");
    const lines = items.filter((i) => id_(i.account_id) && money(i.amount)).map((i) => ({ account: i.account_id, debit: Math.max(0, money(i.amount)), credit: Math.max(0, -money(i.amount)) }));
    const net = lines.reduce((a, l) => a + l.debit - l.credit, 0);
    if (!lines.length) throw new Error("Enter at least one balance.");
    lines.push({ account: cap, debit: Math.max(0, -net), credit: Math.max(0, net) });
    await post({ date: date_(date) ?? new Date().toISOString().slice(0, 10), memo: "Opening balances", kind: "opening", currency: "SAR", by: me.user_id, lines });
    done(); return ok(undefined);
  } catch (e) { return fail(e); }
}

export async function saveRates(rates: Record<string, number>): Promise<Result> {
  try {
    await owner();
    const clean = Object.fromEntries(Object.entries(rates).filter(([k, v]) => CURRENCIES.includes(k) && Number(v) > 0).map(([k, v]) => [k, Number(v)]));
    clean.SAR = 1;
    await q("insert into settings (key, value) values ('fx_to_sar', $1) on conflict (key) do update set value = excluded.value", [JSON.stringify(clean)]);
    done(); return ok(undefined);
  } catch (e) { return fail(e); }
}
