"use client";
import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Wordmark, Mark } from "./brand";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Home, SlidersHorizontal, Plug, Target, CheckSquare, CalendarDays, Briefcase, FileText, Wallet, Users, LogOut, Inbox, MessagesSquare, Activity, FileSearch } from "lucide-react";
import { Avatar } from "./ui";

const ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/prospects", label: "Prospects", icon: Target },
  { href: "/inbox", label: "Email", icon: Inbox },
  { href: "/chat", label: "Chat & tickets", icon: MessagesSquare },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/briefs", label: "Briefs", icon: FileSearch, lead: true },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/clients", label: "Clients", icon: Briefcase },
  { href: "/docs", label: "Quotes & invoices", icon: FileText },
  { href: "/money", label: "Finance", icon: Wallet },
  { href: "/activity", label: "My activity", icon: Activity },
  { href: "/team", label: "Team", icon: Users, lead: true },
  { href: "/connections", label: "Connections", icon: Plug, owner: true },
  { href: "/settings", label: "Settings", icon: SlidersHorizontal },
];
const MOBILE = ["/", "/prospects", "/chat", "/tasks", "/calendar"];

/** Shows or hides the desktop side panel; the choice is kept in a cookie so the page loads the same way next time. */
function setNav(hidden: boolean) {
  const root = document.getElementById("hq-app");
  if (root) root.dataset.nav = hidden ? "hidden" : "shown";
  document.cookie = `hq-nav=${hidden ? "hidden" : "shown"}; path=/; max-age=31536000; samesite=lax`;
}
export function NavToggle() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "\\") { e.preventDefault(); setNav(document.getElementById("hq-app")?.dataset.nav !== "hidden"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <button onClick={() => setNav(false)} title="Show side panel (Ctrl or Cmd + \\)" aria-label="Show side panel"
      className="hq-open no-print fixed left-4 top-4 z-30 hidden h-10 w-10 place-items-center rounded-full border border-line bg-panel text-zinc-300 hover:text-mineral">
      <PanelLeftOpen size={18} />
    </button>
  );
}

export function Nav({ name, role, signOutAction, meId, avatarV, badges = {} }: { name: string; role: string; signOutAction: () => Promise<void>; meId?: string; avatarV?: string | null; badges?: Record<string, number> }) {
  const path = usePathname();
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  const items = ITEMS.filter((i) => (!i.lead || role !== "member") && (!i.owner || role === "owner"));
  return (
    <>
      <aside className="hq-side no-print fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-ink p-4 md:flex">
        <div className="mb-9 flex items-center justify-between gap-2 px-2 pt-1">
          <Link href="/" className="flex items-center gap-2.5">
            <Mark className="h-7 w-7" />
            <Wordmark className="h-[19px] w-auto text-mineral" />
          </Link>
          <button onClick={() => setNav(true)} title="Hide side panel (Ctrl or Cmd + \\)" aria-label="Hide side panel" className="grid h-8 w-8 place-items-center rounded-full text-zinc-500 hover:bg-raised hover:text-mineral">
            <PanelLeftClose size={17} />
          </button>
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {items.map(({ href, label, icon: I }) => (
            <Link key={href} href={href} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${active(href) ? "bg-raised text-mineral" : "text-zinc-400 hover:bg-white/[.03] hover:text-zinc-100"}`}>
              <I size={17} className={active(href) ? "text-citron" : ""} /> <span className="flex-1">{label}</span>{badges[href] ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-citron px-1 text-[10px] font-semibold text-[#20211f]">{badges[href] > 99 ? "99+" : badges[href]}</span> : active(href) && <span className="dot text-citron" />}
            </Link>
          ))}
        </nav>
        <form action={signOutAction} className="border-t border-line pt-3">
          <Link href="/settings" className="flex items-center gap-2.5 rounded-xl px-2 py-1 hover:bg-white/[.03]">
            {meId && <Avatar name={name} id={meId} v={avatarV} size={30} />}
            <span className="min-w-0"><span className="block truncate text-sm">{name}</span><span className="block text-xs capitalize text-zinc-500">{role}</span></span>
          </Link>
          <button className="mt-2 flex items-center gap-2 px-2 text-xs text-zinc-500 hover:text-zinc-200"><LogOut size={14} /> Sign out</button>
        </form>
      </aside>
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-ink/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        {items.filter((i) => MOBILE.includes(i.href)).map(({ href, label, icon: I }) => (
          <Link key={href} href={href} className={`flex flex-col items-center gap-1 py-2.5 text-[10px] ${active(href) ? "text-mineral" : "text-zinc-500"}`}>
            <span className="relative"><I size={20} className={active(href) ? "text-citron" : ""} />{badges[href] ? <span className="absolute -right-2 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-citron px-1 text-[9px] font-semibold text-[#20211f]">{badges[href] > 9 ? "9+" : badges[href]}</span> : null}</span> {label.split(" ")[0]}
          </Link>
        ))}
      </nav>
    </>
  );
}

export function MobileMore({ role }: { role: string }) {
  const items = ITEMS.filter((i) => !MOBILE.includes(i.href) && (!i.lead || role !== "member") && (!i.owner || role === "owner"));
  return (
    <>
    <div className="no-print -mx-4 mb-5 flex items-center justify-between border-b border-line px-4 pb-3 pt-[env(safe-area-inset-top)] md:hidden">
      <Link href="/" aria-label="Home"><Wordmark className="h-[18px] w-auto text-mineral" /></Link>
      <Mark className="h-7 w-7" />
    </div>
    <div className="no-print mb-4 flex gap-2 overflow-x-auto md:hidden">
      {items.map(({ href, label, icon: I }) => (
        <Link key={href} href={href} className="chip shrink-0 border border-zinc-700 py-1.5 text-zinc-300"><I size={13} /> {label}</Link>
      ))}
    </div>
    </>
  );
}
