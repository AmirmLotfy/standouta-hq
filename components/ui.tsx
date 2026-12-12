import Link from "next/link";
import { stageOf, type Stage } from "@/lib/types";
import { initials } from "@/lib/format";

export function StageBadge({ stage }: { stage: Stage }) {
  const s = stageOf(stage);
  return <span className={`chip ${s.tone}`}>{s.label}</span>;
}

/** Pass id to show the person's photo (the route falls back to their initials); v changes when the photo does. */
export function Avatar({ name, color, size = 28, id, v }: { name: string; color?: string | null; size?: number; id?: string | null; v?: string | null }) {
  if (id) return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/api/avatar/${encodeURIComponent(id)}${v ? `?v=${v}` : ""}`} alt={name} title={name} width={size} height={size} loading="lazy" className="inline-block shrink-0 rounded-full object-cover" style={{ width: size, height: size, background: color ?? "#e5f06a" }} />
  );
  return (
    <span className="inline-grid shrink-0 place-items-center rounded-full text-[11px] font-semibold text-[#20211f]" style={{ width: size, height: size, background: color ?? "#e5f06a" }} title={name}>
      {initials(name)}
    </span>
  );
}

export function Ring({ value, max, size = 120, label, sub }: { value: number; max: number; size?: number; label: string; sub?: string }) {
  const pct = Math.min(1, max ? value / max : 0);
  const r = size / 2 - 9, c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#31332f" strokeWidth={9} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#e5f06a" strokeWidth={9} fill="none" strokeLinecap="butt" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      <div className="absolute text-center">
        <div className="text-2xl font-semibold tabular-nums">{value}<span className="text-sm text-zinc-500">/{max}</span></div>
        <div className="text-[11px] text-zinc-400">{label}</div>
        {sub && <div className="text-[10px] text-zinc-500">{sub}</div>}
      </div>
    </div>
  );
}

export function Bar({ value, max, color = "var(--color-brand)" }: { value: number; max: number; color?: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, max ? (value / max) * 100 : 0)}%`, background: color }} />
    </div>
  );
}

export function Section({ title, action, children, className = "" }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card p-4 md:p-5 ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100"><span className="dot text-citron" />{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-zinc-500">{children}</p>;
}

export function PageHead({ title, sub, actions }: { title: string; sub?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="h1">{title}</h1>{sub && <p className="muted mt-1">{sub}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function LinkCard({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="block rounded-xl border border-transparent px-3 py-2.5 transition hover:border-line hover:bg-white/[.03]">{children}</Link>;
}
