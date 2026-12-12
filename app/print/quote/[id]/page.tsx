import { notFound } from "next/navigation";
import { getMe } from "@/lib/me";
import { one } from "@/lib/db";
import { totals, type QuoteItem } from "@/lib/quote";
import { PrintButton } from "@/components/print-button";

export const dynamic = "force-dynamic";
const L = {
  en: { quote: "Quotation", to: "Prepared for", date: "Date", valid: "Valid until", item: "Service", qty: "Qty", price: "Price", amount: "Amount", sub: "Subtotal", disc: "Discount", vat: "VAT", total: "Total", notes: "Notes", by: "Issued by Frameless, the company behind Standouta" },
  ar: { quote: "عرض سعر", to: "مقدم إلى", date: "التاريخ", valid: "صالح حتى", item: "الخدمة", qty: "الكمية", price: "السعر", amount: "المبلغ", sub: "المجموع الفرعي", disc: "الخصم", vat: "ضريبة القيمة المضافة", total: "الإجمالي", notes: "ملاحظات", by: "صادر عن فريملس، الشركة المالكة لعلامة ستاندأوتا" },
};
export default async function PrintQuote({ params }: { params: Promise<{ id: string }> }) {
  await getMe();
  const { id } = await params;
  const qt = await one("select qq.*, p.company from quotes qq left join prospects p on p.id = qq.prospect_id where qq.id = $1", [id]);
  if (!qt) notFound();
  const t = L[qt.language as "en" | "ar"] ?? L.en;
  const items = qt.items as QuoteItem[];
  const tot = totals(items, qt.discount, qt.vat_pct);
  const f = (n: number) => `${n.toLocaleString("en", { maximumFractionDigits: 2 })} ${qt.currency}`;
  const d = (x: string | Date) => new Date(x).toLocaleDateString(qt.language === "ar" ? "ar-SA-u-nu-latn" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <div dir={qt.language === "ar" ? "rtl" : "ltr"} className="mx-auto max-w-3xl p-8 md:p-12">
      <PrintButton />
      <header className="mb-10 flex items-start justify-between">
        <div><div className="text-2xl font-bold tracking-tight">Standouta</div><div className="text-xs text-zinc-500">standouta.com</div></div>
        <div className="text-end"><div className="text-xl font-semibold">{t.quote}</div><div className="text-sm text-zinc-500">{qt.number}</div></div>
      </header>
      <div className="mb-8 grid grid-cols-2 gap-6 text-sm">
        <div><div className="text-xs uppercase text-zinc-500">{t.to}</div><div className="font-medium">{qt.company ?? ""}</div><div className="mt-1 text-zinc-600">{qt.title}</div></div>
        <div className="text-end"><div><span className="text-zinc-500">{t.date}: </span>{d(qt.created_at)}</div>{qt.valid_until && <div><span className="text-zinc-500">{t.valid}: </span>{d(qt.valid_until)}</div>}</div>
      </div>
      <table className="w-full text-sm">
        <thead><tr className="border-b-2 border-zinc-900 text-start text-xs uppercase text-zinc-500"><th className="py-2 text-start">{t.item}</th><th className="w-14 text-center">{t.qty}</th><th className="w-32 text-end">{t.price}</th><th className="w-32 text-end">{t.amount}</th></tr></thead>
        <tbody>{items.map((i, n) => (
          <tr key={n} className="border-b border-zinc-200 align-top"><td className="py-3"><div className="font-medium">{i.name}</div>{i.description && <div className="text-xs text-zinc-500">{i.description}</div>}</td><td className="py-3 text-center">{i.qty}</td><td className="py-3 text-end tabular-nums">{f(i.price)}</td><td className="py-3 text-end tabular-nums">{f(i.qty * i.price)}</td></tr>
        ))}</tbody>
      </table>
      <div className="ms-auto mt-6 w-72 space-y-1 text-sm">
        <div className="flex justify-between"><span>{t.sub}</span><span className="tabular-nums">{f(tot.subtotal)}</span></div>
        {Number(qt.discount) > 0 && <div className="flex justify-between"><span>{t.disc}</span><span className="tabular-nums">- {f(Number(qt.discount))}</span></div>}
        <div className="flex justify-between"><span>{t.vat} {Number(qt.vat_pct)}%</span><span className="tabular-nums">{f(tot.vatAmount)}</span></div>
        <div className="flex justify-between border-t-2 border-zinc-900 pt-2 text-lg font-bold"><span>{t.total}</span><span className="tabular-nums">{f(tot.total)}</span></div>
      </div>
      {qt.notes && <div className="mt-10 text-sm"><div className="mb-1 text-xs uppercase text-zinc-500">{t.notes}</div><p className="whitespace-pre-wrap text-zinc-700">{qt.notes}</p></div>}
      <footer className="mt-16 border-t border-zinc-200 pt-4 text-xs text-zinc-500">{t.by}</footer>
    </div>
  );
}
