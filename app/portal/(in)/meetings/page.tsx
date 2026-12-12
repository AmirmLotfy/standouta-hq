import { CalendarCheck, Video, Phone, MapPin } from "lucide-react";
import { requirePortal } from "@/lib/portal";
import { q } from "@/lib/db";
import { P } from "@/lib/portal-i18n";
import { portalProjects } from "@/lib/portal-data";
import { MeetingRequest, CancelMeeting } from "@/components/portal-forms";

export const dynamic = "force-dynamic";

export default async function PortalMeetings() {
  const u = await requirePortal();
  const w = P[u.language];
  const [rows, projects] = await Promise.all([
    q<{ id: string; topic: string; details: string | null; mode: string; options: string[]; minutes: number; status: string; confirmed_at: string | null; staff_note: string | null; meeting_link: string | null; location: string | null }>(`
      select mr.*, e.meeting_link, e.location from meeting_requests mr left join events e on e.id = mr.event_id where mr.client_id = $1 order by mr.status not in ('requested','confirmed'), coalesce(mr.confirmed_at, mr.created_at) desc`, [u.client_id]),
    portalProjects(u),
  ]);
  const when = (d: string) => new Intl.DateTimeFormat(u.language === "ar" ? "ar-EG" : "en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: u.tz }).format(new Date(d));
  const Icon = { online: Video, phone: Phone, in_person: MapPin } as Record<string, typeof Video>;
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">{w.meetings}</h1>
      <MeetingRequest w={w} projects={projects.filter((p) => p.status !== "delivered").map((p) => ({ id: p.id, name: p.name }))} />
      {rows.length === 0 ? <p className="text-sm text-[#8a8b83]">{w.noMeetings}</p> : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map((m) => { const I = Icon[m.mode] ?? Video; const upcoming = m.status === "confirmed" && m.confirmed_at && new Date(m.confirmed_at) > new Date(); return (
            <div key={m.id} className={`rounded-2xl p-5 ${upcoming ? "bg-[#20211f] text-white" : "bg-white shadow-sm"}`}>
              <div className="flex items-start justify-between gap-2"><h3 className="font-semibold" dir="auto">{m.topic}</h3><span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs ${upcoming ? "bg-[#e5f06a] text-[#20211f]" : "bg-[#e8e9e3]"}`}>{w.meetStatus[m.status]}</span></div>
              <div className={`mt-1 flex items-center gap-1.5 text-sm ${upcoming ? "text-[#c9cac2]" : "text-[#6d6e67]"}`}><I size={14} /> {w.modes[m.mode]} · {m.minutes} {w.minutes}</div>
              {m.status === "confirmed" && m.confirmed_at && <div className="mt-3 flex items-center gap-2 text-[15px] font-medium"><CalendarCheck size={16} /> {when(m.confirmed_at)}</div>}
              {m.status === "requested" && <ul className="mt-3 space-y-1 text-sm text-[#55564f]">{m.options.map((o) => <li key={o}>· {when(o)}</li>)}</ul>}
              {m.staff_note && <p className={`mt-2 text-sm ${upcoming ? "text-[#c9cac2]" : "text-[#6d6e67]"}`} dir="auto">{m.staff_note}</p>}
              <div className="mt-3 flex items-center gap-3">
                {upcoming && m.meeting_link && <a href={m.meeting_link} target="_blank" rel="noreferrer" className="rounded-full bg-[#e5f06a] px-4 py-1.5 text-sm font-semibold text-[#20211f]">{w.join}</a>}
                {upcoming && m.location && <span className="text-sm">{m.location}</span>}
                {["requested", "confirmed"].includes(m.status) && (!m.confirmed_at || new Date(m.confirmed_at) > new Date()) && <CancelMeeting id={m.id} w={w} />}
              </div>
            </div>
          ); })}
        </div>
      )}
    </div>
  );
}
