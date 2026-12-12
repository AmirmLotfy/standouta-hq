"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, FolderKanban, MessageSquareText, CalendarDays, FileText } from "lucide-react";

export function PortalNav({ w }: { w: { home: string; projects: string; requests: string; meetings: string; documents: string } }) {
  const path = usePathname();
  const items = [["/portal", w.home, Home], ["/portal/requests", w.requests, MessageSquareText], ["/portal/meetings", w.meetings, CalendarDays], ["/portal/documents", w.documents, FileText]] as const;
  return (
    <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-3 pb-2">
      {items.map(([href, label, I]) => {
        const on = href === "/portal" ? path === "/portal" || path.startsWith("/portal/projects") : path.startsWith(href);
        return <Link key={href} href={href} className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition ${on ? "bg-[#20211f] text-white" : "text-[#55564f] hover:bg-black/5"}`}><I size={15} /> {label}</Link>;
      })}
    </nav>
  );
}
