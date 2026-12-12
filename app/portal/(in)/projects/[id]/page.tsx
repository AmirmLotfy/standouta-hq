import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, Link2 } from "lucide-react";
import { requirePortal } from "@/lib/portal";
import { q } from "@/lib/db";
import { P } from "@/lib/portal-i18n";
import { portalProject, portalUpdates } from "@/lib/portal-data";
import { NewRequest, MeetingRequest } from "@/components/portal-forms";
import { fmtDate } from "@/lib/docs";

export const dynamic = "force-dynamic";

export default async function PortalProject({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePortal();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const p = await portalProject(u, id);
  if (!p) notFound();
  const w = P[u.language];
  const [ms, updates] = await Promise.all([
    q<{ id: string; title: string; due_on: string | null; done_at: string | null }>("select id, title, due_on, done_at from project_milestones where project_id = $1 and visible_to_client order by sort, created_at", [id]),
    portalUpdates(u, id),
  ]);
  const done = ms.filter((m) => m.done_at).length;
  const pct = ms.length ? Math.round((done / ms.length) * 100) : p.status === "delivered" ? 100 : 0;
  const next = ms.find((m) => !m.done_at);
  return (
    <div className="space-y-6">
      <Link href="/portal" className="inline-flex items-center gap-1.5 text-sm text-[#6d6e67] hover:text-[#20211f]"><ArrowLeft size={15} className="rtl:rotate-180" /> {w.back}</Link>
      <div className="rounded-[24px] bg-[#20211f] p-6 text-white sm:p-8">
        <h1 className="text-2xl font-semibold sm:text-3xl" dir="auto">{p.name}</h1>
        {p.summary && <p className="mt-2 max-w-2xl text-[#c9cac2]" dir="auto">{p.summary}</p>}
        <div className="mt-6 flex items-end justify-between gap-4"><div className="text-5xl font-semibold tabular-nums">{pct}%</div><div className="text-sm text-[#b9bab2]">{done}/{ms.length} {w.milestones}{p.due_on ? ` · ${fmtDate(p.due_on, u.language)}` : ""}</div></div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#e5f06a]" style={{ width: `${pct}%` }} /></div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-semibold">{w.milestones}</h2>
          <ol className="relative space-y-0">
            {ms.map((m, i) => (
              <li key={m.id} className="flex gap-3 pb-4 last:pb-0">
                <div className="flex flex-col items-center"><span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${m.done_at ? "border-[#20211f] bg-[#20211f] text-[#e5f06a]" : m === next ? "border-[#20211f] bg-[#e5f06a]" : "border-[#cfd0c8] bg-white"}`}>{m.done_at && <Check size={13} />}</span>{i < ms.length - 1 && <span className="w-0.5 flex-1 bg-[#e2e3dc]" />}</div>
                <div className="pb-1"><div className={`text-[15px] ${m.done_at ? "text-[#6d6e67]" : "font-medium"}`} dir="auto">{m.title}</div>{(m.done_at || m.due_on) && <div className="text-xs text-[#8a8b83]">{m.done_at ? fmtDate(m.done_at, u.language) : fmtDate(m.due_on, u.language)}</div>}</div>
              </li>
            ))}
          </ol>
        </section>
        <section className="space-y-3">
          <div className="flex flex-wrap gap-2"><NewRequest w={w} projects={[{ id: p.id, name: p.name }]} defaultProject={p.id} /><MeetingRequest w={w} projects={[{ id: p.id, name: p.name }]} /></div>
          <h2 className="pt-2 text-sm font-semibold uppercase tracking-[.14em] text-[#6d6e67]">{w.latest}</h2>
          {updates.length === 0 ? <p className="text-sm text-[#8a8b83]">{w.noUpdates}</p> : updates.map((x) => (
            <article key={x.id} className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="text-xs text-[#8a8b83]">{x.author?.split(" ")[0]} · {fmtDate(x.created_at, u.language)}</div>
              <p className="mt-1 whitespace-pre-line text-[15px]" dir="auto">{x.body}</p>
              {x.link && <a href={x.link} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-medium underline"><Link2 size={14} /> {x.link.replace(/^https:\/\//, "").slice(0, 48)}</a>}
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}
