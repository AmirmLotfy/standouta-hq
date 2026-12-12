import Link from "next/link";
import { requirePortal } from "@/lib/portal";
import { q } from "@/lib/db";
import { P } from "@/lib/portal-i18n";
import { portalProjects } from "@/lib/portal-data";
import { NewRequest } from "@/components/portal-forms";
import { fmtDate } from "@/lib/docs";

export const dynamic = "force-dynamic";

export default async function PortalRequests() {
  const u = await requirePortal();
  const w = P[u.language];
  const [rows, projects] = await Promise.all([
    q<{ id: string; title: string; kind: string; status: string; priority: string; created_at: string; updated_at: string; project: string | null; replies: number }>(`
      select r.id, r.title, r.kind, r.status, r.priority, r.created_at, r.updated_at, p.name project, (select count(*)::int from request_comments c where c.request_id = r.id) replies
      from client_requests r left join projects p on p.id = r.project_id where r.client_id = $1 order by r.status in ('done','declined'), r.updated_at desc`, [u.client_id]),
    portalProjects(u),
  ]);
  const tone: Record<string, string> = { open: "bg-[#99c3e8]/30", in_progress: "bg-[#e5f06a]", waiting_client: "bg-[#f08472] text-white", done: "bg-[#20211f] text-white", declined: "bg-[#e2e3dc]" };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="text-3xl font-semibold">{w.requests}</h1></div>
      <NewRequest w={w} projects={projects.filter((p) => p.status !== "delivered").map((p) => ({ id: p.id, name: p.name }))} open={rows.length === 0} />
      {rows.length === 0 ? <p className="text-sm text-[#8a8b83]">{w.noRequests}</p> : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {rows.map((r, i) => (
            <Link key={r.id} href={`/portal/requests/${r.id}`} className={`flex items-center gap-3 px-4 py-3.5 hover:bg-[#f5f5f0] ${i ? "border-t border-[#eeeee8]" : ""}`}>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium" dir="auto">{r.priority === "urgent" && <span className="me-1.5 text-[#b23a2a]">●</span>}{r.title}</div>
                <div className="text-xs text-[#8a8b83]">{w.kinds[r.kind]}{r.project ? ` · ${r.project}` : ""} · {fmtDate(r.created_at, u.language)}{r.replies ? ` · ${r.replies} ${u.language === "ar" ? "ردود" : r.replies > 1 ? "replies" : "reply"}` : ""}</div>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${tone[r.status]}`}>{w.status[r.status]}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
