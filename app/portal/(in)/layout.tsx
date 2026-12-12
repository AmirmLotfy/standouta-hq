import Link from "next/link";
import { LogOut } from "lucide-react";
import { requirePortal } from "@/lib/portal";
import { portalLogout } from "@/app/portal-actions";
import { Mark, Wordmark } from "@/components/brand";
import { P } from "@/lib/portal-i18n";
import { PortalNav } from "@/components/portal-nav";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const u = await requirePortal();
  const w = P[u.language];
  const ar = u.language === "ar";
  return (
    <div dir={ar ? "rtl" : "ltr"} lang={u.language} className={ar ? "font-[family-name:var(--font-alexandria)]" : ""}>
      <header className="sticky top-0 z-30 border-b border-black/5 bg-[#e8e9e3]/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
          <Link href="/portal" className="flex items-center gap-2.5"><Mark className="h-8 w-8" /><Wordmark className="hidden h-[18px] w-auto sm:block" /></Link>
          <span className="hidden h-5 w-px bg-black/10 sm:block" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium" dir="auto">{u.client_name}</span>
          <form action={portalLogout}><button className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-[#55564f] hover:bg-black/5"><LogOut size={15} /> <span className="hidden sm:inline">{w.signOut}</span></button></form>
        </div>
        <PortalNav w={{ home: w.home, projects: w.projects, requests: w.requests, meetings: w.meetings, documents: w.documents }} />
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-6 sm:pt-10">{children}</main>
    </div>
  );
}
