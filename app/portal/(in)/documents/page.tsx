import { FileText, Receipt, FileSignature, ArrowUpRight } from "lucide-react";
import { requirePortal } from "@/lib/portal";
import { P } from "@/lib/portal-i18n";
import { portalDocs } from "@/lib/portal-data";
import { totals, fmtMoney, fmtDate, type DocItem } from "@/lib/docs";
import { clientStatement } from "@/lib/ledger";
import { Statement } from "@/components/statement";

export const dynamic = "force-dynamic";
const ICON = { quote: FileText, invoice: Receipt, contract: FileSignature } as Record<string, typeof FileText>;

export default async function PortalDocs() {
  const u = await requirePortal();
  const w = P[u.language];
  const [docs, statement] = await Promise.all([portalDocs(u), clientStatement(u.client_id)]);
  const label: Record<string, [string, string]> = { sent: ["Waiting for you", "بانتظارك"], viewed: ["Waiting for you", "بانتظارك"], accepted: ["Accepted", "مقبول"], signed: ["Signed", "موقّعة"], paid: ["Paid", "مدفوعة"], partial: ["Part paid", "مدفوعة جزئيًا"], declined: ["Declined", "مرفوض"] };
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">{w.documents}</h1>
      {statement.lines.length > 0 && <section><h2 className="mb-3 text-lg font-semibold">{u.language === "ar" ? "كشف الحساب" : "Statement of account"}</h2><Statement s={statement} lang={u.language} light /></section>}
      {docs.length === 0 ? <p className="text-sm text-[#8a8b83]">{w.noDocs}</p> : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {docs.map((d, i) => { const I = ICON[d.kind]; const t = totals({ items: d.items as DocItem[], discount: d.discount, vat_pct: d.vat_pct }); const waiting = ["sent", "viewed"].includes(d.status) || (d.kind === "invoice" && d.status === "partial"); return (
            <a key={d.id} href={`/d/${d.public_token}`} className={`flex items-center gap-3 px-4 py-4 hover:bg-[#f5f5f0] ${i ? "border-t border-[#eeeee8]" : ""}`}>
              <I size={20} className="shrink-0 text-[#8a8b83]" />
              <div className="min-w-0 flex-1"><div className="truncate font-medium" dir="auto">{d.title}</div><div className="text-xs text-[#8a8b83]">{w.docKinds[d.kind]} {d.number} · {fmtDate(d.created_at, u.language)}</div></div>
              {d.kind !== "contract" && <span className="hidden text-sm tabular-nums sm:block">{fmtMoney(t.total, d.currency, u.language)}</span>}
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${waiting ? "bg-[#e5f06a]" : "bg-[#e8e9e3]"}`}>{(label[d.status] ?? [d.status, d.status])[u.language === "ar" ? 1 : 0]}</span>
              <ArrowUpRight size={16} className="shrink-0 text-[#8a8b83] rtl:-scale-x-100" />
            </a>
          ); })}
        </div>
      )}
    </div>
  );
}
