import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getMe, isLead } from "@/lib/me";
import { q } from "@/lib/db";
import { company, templateLists } from "@/lib/biz";
import { PageHead, Section } from "@/components/ui";
import { CompanyForm, CatalogEditor, TemplateEditor, TemplateGallery } from "@/components/doc-settings";

export const dynamic = "force-dynamic";

export default async function DocSettings() {
  const me = await getMe();
  if (!isLead(me.role)) redirect("/docs");
  const [co, catalog, templates, lists] = await Promise.all([
    company(),
    q("select id, name, name_ar, description, description_ar, unit, price, currency, active from catalog_items order by sort"),
    q("select id, name, language, body, is_default from contract_templates order by language, is_default desc, name"),
    templateLists(),
  ]);
  return (
    <div className="space-y-5">
      <Link href="/docs" className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-mineral"><ArrowLeft size={15} /> Documents</Link>
      <PageHead title="Prices & templates" sub="Set these once. Every quote, invoice and contract, and every draft Claude writes, starts from them." />
      <Section title="Quote templates"><TemplateGallery templates={lists.templates} owner={me.role === "owner"} /></Section>
      <Section title="Price list">{me.role === "owner" ? <CatalogEditor initial={JSON.parse(JSON.stringify(catalog))} /> : <p className="text-sm text-zinc-500">Only Amir sets prices.</p>}</Section>
      <Section title="Company details on documents"><CompanyForm initial={co} owner={me.role === "owner"} /></Section>
      <Section title="Contract templates"><TemplateEditor initial={JSON.parse(JSON.stringify(templates))} /></Section>
    </div>
  );
}
