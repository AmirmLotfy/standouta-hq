import { notFound } from "next/navigation";
import { getMe } from "@/lib/me";
import { one } from "@/lib/db";
import { PrintButton } from "@/components/print-button";
import { isArabic } from "@/lib/format";

export const dynamic = "force-dynamic";
export default async function PrintContract({ params }: { params: Promise<{ id: string }> }) {
  await getMe();
  const { id } = await params;
  const c = await one("select * from contracts where id = $1", [id]);
  if (!c) notFound();
  const rtl = isArabic(c.body);
  return (
    <div dir={rtl ? "rtl" : "ltr"} className="mx-auto max-w-3xl p-8 text-[15px] leading-7 md:p-12">
      <PrintButton />
      <div className="mb-8 flex justify-between text-xs text-zinc-500"><span>Standouta · Frameless</span><span>{c.number}</span></div>
      {String(c.body).split(/\n{2,}/).map((block: string, i: number) =>
        block.startsWith("# ") ? <h1 key={i} className="mb-6 text-center text-2xl font-bold">{block.slice(2)}</h1>
        : block.startsWith("## ") ? <h2 key={i} className="mb-2 mt-6 text-lg font-semibold">{block.slice(3)}</h2>
        : <p key={i} className="mb-3 whitespace-pre-wrap">{block}</p>)}
    </div>
  );
}
