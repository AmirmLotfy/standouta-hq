import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Link2 } from "lucide-react";
import { requirePortal } from "@/lib/portal";
import { q, one } from "@/lib/db";
import { P } from "@/lib/portal-i18n";
import { ReplyBox } from "@/components/portal-forms";
import { fmtDate } from "@/lib/docs";

export const dynamic = "force-dynamic";

export default async function PortalRequest({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePortal();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const r = await one<{ id: string; title: string; body: string; kind: string; status: string; links: string[]; created_at: string; from_name: string | null; project: string | null }>(
    "select r.*, u.name from_name, p.name project from client_requests r left join portal_users u on u.id = r.portal_user_id left join projects p on p.id = r.project_id where r.id = $1 and r.client_id = $2", [id, u.client_id]);
  if (!r) notFound();
  const w = P[u.language];
  const comments = await q<{ id: string; body: string; created_at: string; staff: boolean; who: string }>(
    "select c.id, c.body, c.created_at, c.member_id is not null staff, coalesce(m.full_name, pu.name) who from request_comments c left join members m on m.user_id = c.member_id left join portal_users pu on pu.id = c.portal_user_id where c.request_id = $1 order by c.created_at", [id]);
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/portal/requests" className="inline-flex items-center gap-1.5 text-sm text-[#6d6e67] hover:text-[#20211f]"><ArrowLeft size={15} className="rtl:rotate-180" /> {w.requests}</Link>
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2"><h1 className="text-xl font-semibold" dir="auto">{r.title}</h1><span className="rounded-full bg-[#e8e9e3] px-2.5 py-1 text-xs font-medium">{w.status[r.status]}</span></div>
        <div className="mt-1 text-xs text-[#8a8b83]">{r.from_name ?? w.you} · {w.kinds[r.kind]}{r.project ? ` · ${r.project}` : ""} · {fmtDate(r.created_at, u.language)}</div>
        <p className="mt-4 whitespace-pre-line text-[15px]" dir="auto">{r.body}</p>
        {r.links?.length > 0 && <div className="mt-3 flex flex-wrap gap-3">{r.links.map((l) => <a key={l} href={l} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm underline"><Link2 size={14} /> {l.replace(/^https:\/\//, "").slice(0, 40)}</a>)}</div>}
      </div>
      <ol className="space-y-3">
        {comments.map((c) => (
          <li key={c.id} className={`max-w-[85%] rounded-2xl p-4 ${c.staff ? "bg-[#20211f] text-white" : "ms-auto bg-white shadow-sm"}`}>
            <div className={`text-xs ${c.staff ? "text-[#e5f06a]" : "text-[#8a8b83]"}`}>{c.staff ? `${c.who.split(" ")[0]} · ${w.team}` : c.who} · {fmtDate(c.created_at, u.language)}</div>
            <p className="mt-1 whitespace-pre-line text-[15px]" dir="auto">{c.body}</p>
          </li>
        ))}
      </ol>
      {!["declined"].includes(r.status) && <ReplyBox id={r.id} w={w} />}
    </div>
  );
}
