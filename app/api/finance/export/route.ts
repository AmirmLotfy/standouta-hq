import { getMe, isLead } from "@/lib/me";
import { q } from "@/lib/db";

const cell = (v: unknown) => { const s = v == null ? "" : String(v); const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };

/** The journal for a period as CSV, for an accountant. Amir and Nouran only. */
export async function GET(req: Request) {
  const me = await getMe();
  if (!isLead(me.role)) return new Response("Not allowed", { status: 403 });
  const u = new URL(req.url);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(u.searchParams.get("from") ?? "") ? u.searchParams.get("from")! : "1900-01-01";
  const to = /^\d{4}-\d{2}-\d{2}$/.test(u.searchParams.get("to") ?? "") ? u.searchParams.get("to")! : "2999-12-31";
  const rows = await q(`select e.entry_date, e.memo, e.source_kind, e.currency, e.fx_rate, a.code, a.name account, l.debit, l.credit, l.base_debit, l.base_credit, c.name client, l.memo line_memo, e.id entry_id
    from journal_lines l join journal_entries e on e.id = l.entry_id join fin_accounts a on a.id = l.account_id left join clients c on c.id = l.client_id
    where e.entry_date between $1 and $2 order by e.entry_date, e.created_at, l.id`, [from, to]);
  const head = ["date", "memo", "source", "currency", "rate_to_sar", "account_code", "account", "debit", "credit", "debit_sar", "credit_sar", "client", "line_memo", "entry_id"];
  const body = rows.map((r) => [String(r.entry_date).slice(0, 10), r.memo, r.source_kind, r.currency, r.fx_rate, r.code, r.account, r.debit, r.credit, r.base_debit, r.base_credit, r.client, r.line_memo, r.entry_id].map(cell).join(","));
  return new Response("﻿" + [head.join(","), ...body].join("\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="standouta-journal-${from}-to-${to}.csv"` } });
}
