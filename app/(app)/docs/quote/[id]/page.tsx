import { notFound } from "next/navigation";
import { getMe } from "@/lib/me";
import { q, one } from "@/lib/db";
import { PageHead } from "@/components/ui";
import { QuoteBuilder } from "@/components/quote-builder";

export const dynamic = "force-dynamic";
export default async function QuotePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ prospect?: string }> }) {
  await getMe();
  const { id } = await params; const sp = await searchParams;
  const prospects = await q<{ id: string; company: string }>("select id, company from prospects where stage not in ('lost') order by (stage in ('replied','meeting','proposal','won')) desc, company limit 600");
  const existing = id === "new" ? null : await one("select * from quotes where id = $1", [id]);
  if (id !== "new" && !existing) notFound();
  const initial = existing
    ? { id: existing.id, prospect_id: existing.prospect_id, title: existing.title, currency: existing.currency, items: existing.items, discount: Number(existing.discount), vat_pct: Number(existing.vat_pct), notes: existing.notes ?? "", language: existing.language, valid_until: existing.valid_until ? new Date(existing.valid_until).toISOString().slice(0, 10) : "" }
    : { prospect_id: sp.prospect ?? null, title: "", currency: "SAR", items: [{ name: "Website design & development", qty: 1, price: 0 }], discount: 0, vat_pct: 15, notes: "", language: "en", valid_until: "" };
  return (<div><PageHead title={existing ? `Quote ${existing.number}` : "New quote"} /><QuoteBuilder initial={initial} prospects={prospects} /></div>);
}
