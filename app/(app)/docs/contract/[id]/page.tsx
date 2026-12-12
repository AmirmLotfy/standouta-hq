import { notFound } from "next/navigation";
import { Printer } from "lucide-react";
import { getMe } from "@/lib/me";
import { one } from "@/lib/db";
import { saveContractBody } from "@/app/actions";
import { PageHead } from "@/components/ui";
import { isArabic } from "@/lib/format";

export const dynamic = "force-dynamic";
export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  await getMe();
  const { id } = await params;
  const c = await one("select * from contracts where id = $1", [id]);
  if (!c) notFound();
  const missing = Array.from(new Set(String(c.body).match(/{{\s*\w+\s*}}/g) ?? []));
  return (
    <div>
      <PageHead title={c.number} sub={c.title} actions={<a href={`/print/contract/${id}`} target="_blank" className="btn-ghost"><Printer size={15} /> Print or save PDF</a>} />
      {missing.length > 0 && <p className="mb-3 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-200">Still to fill in: {missing.join(", ")}</p>}
      <form action={saveContractBody.bind(null, id)} className="space-y-3">
        <input name="title" defaultValue={c.title} className="input" />
        <textarea name="body" defaultValue={c.body} rows={30} dir={isArabic(c.body) ? "rtl" : "ltr"} className="input font-mono text-xs leading-relaxed" />
        <button className="btn-primary">Save</button>
      </form>
    </div>
  );
}
