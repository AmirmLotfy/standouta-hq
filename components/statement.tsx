import type { clientStatement } from "@/lib/ledger";
import { fmtMoney } from "@/lib/docs";

type S = Awaited<ReturnType<typeof clientStatement>>;
const W = {
  en: { owed: "Balance due", overdue: "overdue", nothing: "Nothing is due. Thank you.", date: "Date", item: "Item", amount: "Amount", balance: "Balance", invoice: "Invoice", payment: "Payment received", due: "due", none: "No invoices yet." },
  ar: { owed: "الرصيد المستحق", overdue: "متأخر", nothing: "لا يوجد مبلغ مستحق. شكرًا لكم.", date: "التاريخ", item: "البند", amount: "المبلغ", balance: "الرصيد", invoice: "فاتورة", payment: "دفعة مستلمة", due: "تستحق", none: "لا توجد فواتير بعد." },
};

/** A statement of account. `light` is the client portal's look; the default suits HQ. */
export function Statement({ s, lang = "en", light = false, staff = false }: { s: S; lang?: "en" | "ar"; light?: boolean; staff?: boolean }) {
  const w = W[lang];
  const due = Object.entries(s.balance).filter(([, v]) => Math.abs(v) > 0.009);
  const muted = light ? "text-[#8a8b83]" : "text-zinc-500", line = light ? "border-[#eeeee8]" : "border-line";
  const href = (l: S["lines"][number]) => (staff ? `/docs/${l.doc_id}` : l.token ? `/d/${l.token}` : undefined);
  return (
    <div className="space-y-4" dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="flex flex-wrap gap-3">
        {due.length === 0 ? <p className={`text-sm ${muted}`}>{s.lines.length ? w.nothing : w.none}</p> : due.map(([cur, v]) => (
          <div key={cur} className={`rounded-2xl px-4 py-3 ${light ? "bg-white shadow-sm" : "card"}`}>
            <div className={`text-xs ${muted}`}>{w.owed}</div><div className="text-2xl font-semibold tabular-nums">{fmtMoney(v, cur, lang)}</div>
            {s.overdue[cur] ? <div className="mt-0.5 text-xs text-[#d4553f]">{fmtMoney(s.overdue[cur], cur, lang)} {w.overdue}</div> : null}
          </div>
        ))}
      </div>
      {s.lines.length > 0 && (
        <div className={`overflow-x-auto rounded-2xl ${light ? "bg-white shadow-sm" : ""}`}>
          <table className="w-full min-w-[520px] text-sm">
            <thead><tr className={`text-start text-xs ${muted}`}><th className="px-3 py-2 text-start font-normal">{w.date}</th><th className="px-3 py-2 text-start font-normal">{w.item}</th><th className="px-3 py-2 text-end font-normal">{w.amount}</th><th className="px-3 py-2 text-end font-normal">{w.balance}</th></tr></thead>
            <tbody>{s.lines.map((l, i) => { const h = href(l); return (
              <tr key={i} className={`border-t ${line}`}>
                <td className={`px-3 py-2 tabular-nums ${muted}`}>{l.date}</td>
                <td className="px-3 py-2">{h ? <a href={h} className="hover:underline">{l.kind === "invoice" ? `${w.invoice} ${l.ref}` : `${w.payment} · ${l.ref}`}</a> : l.ref}{l.kind === "invoice" && l.due_date && <span className={`ms-1 text-xs ${muted}`}>({w.due} {l.due_date})</span>}{l.kind === "invoice" && <div className={`max-w-[260px] truncate text-xs ${muted}`} dir="auto">{l.title}</div>}</td>
                <td className={`px-3 py-2 text-end tabular-nums ${l.amount < 0 ? "text-[#3d9a5f]" : ""}`}>{fmtMoney(l.amount, l.currency, lang)}</td>
                <td className="px-3 py-2 text-end font-medium tabular-nums">{fmtMoney(l.balance ?? 0, l.currency, lang)}</td>
              </tr>); })}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
