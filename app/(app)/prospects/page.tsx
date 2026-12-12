import Link from "next/link";
import { Plus, Search, Star, LayoutGrid, List } from "lucide-react";
import { getMe } from "@/lib/me";
import { q } from "@/lib/db";
import { members } from "@/lib/data";
import { STAGES, type Stage } from "@/lib/types";
import { PageHead, StageBadge, Avatar, Empty } from "@/components/ui";
import { ago } from "@/lib/format";
import { ClaimButton } from "@/components/prospect-actions";

export const dynamic = "force-dynamic";
type SP = { q?: string; stage?: string; city?: string; industry?: string; view?: string; owner?: string; page?: string };

export default async function Prospects({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await getMe();
  const sp = await searchParams;
  const board = sp.view === "board";
  const where: string[] = ["true"]; const args: unknown[] = [];
  const add = (sql: string, v: unknown) => { args.push(v); where.push(sql.replace("$?", `$${args.length}`)); };
  if (sp.q) add("(p.company ilike $? or p.domain ilike $? or p.city ilike $?)".replaceAll("$?", `$${args.length + 1}`), `%${sp.q}%`);
  if (sp.stage) add("p.stage = $?", sp.stage);
  if (sp.city) add("p.city = $?", sp.city);
  if (sp.industry) add("p.industry = $?", sp.industry);
  if (sp.view === "mine") add("p.owner_id = $?", me.user_id);
  if (sp.view === "pool") where.push("p.owner_id is null");
  if (sp.view === "hero") where.push("p.is_hero");
  if (sp.owner) add("p.owner_id = $?", sp.owner);
  const page = Math.max(1, Number(sp.page ?? 1)); const per = board ? 400 : 50;
  const [rows, team, facets, total] = await Promise.all([
    q(`select p.id, p.company, p.domain, p.city, p.country, p.industry, p.stage, p.is_hero, p.owner_id, p.fit_class, p.updated_at, p.do_not_contact,
          array_length(p.emails,1) n_emails, m.full_name owner_name, m.color owner_color
       from prospects p left join members m on m.user_id = p.owner_id
       where ${where.join(" and ")}
       order by p.is_hero desc, (p.owner_id = '${me.user_id.replace(/'/g, "")}') desc nulls last, coalesce(p.fit_class,0) desc, p.updated_at desc
       limit ${per} offset ${(page - 1) * per}`, args),
    members(),
    q<{ k: string; v: string; n: number }>(`select 'city' k, city v, count(*)::int n from prospects where city is not null group by city
       union all select 'industry', industry, count(*)::int from prospects where industry is not null group by industry order by n desc`),
    q<{ n: number }>(`select count(*)::int n from prospects p where ${where.join(" and ")}`, args),
  ]);
  const cities = facets.filter((f) => f.k === "city"), industries = facets.filter((f) => f.k === "industry");
  const qs = (patch: Partial<SP>) => { const u = new URLSearchParams(Object.entries({ ...sp, ...patch, page: patch.page ?? undefined }).filter(([, v]) => v) as [string, string][]); return `/prospects?${u}`; };

  return (
    <div>
      <PageHead title="Prospects" sub={`${total[0]?.n ?? 0} companies`} actions={<>
        <Link href={qs({ view: board ? undefined : "board" })} className="btn-ghost">{board ? <List size={16} /> : <LayoutGrid size={16} />} {board ? "List" : "Board"}</Link>
        <Link href="/prospects/new" className="btn-primary"><Plus size={16} /> Add prospect</Link>
      </>} />

      <form className="card mb-4 grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-6">
        {sp.view && <input type="hidden" name="view" value={sp.view} />}
        <label className="relative lg:col-span-2"><Search size={15} className="absolute left-3 top-2.5 text-zinc-500" /><input name="q" defaultValue={sp.q} placeholder="Search company, site or city" className="input pl-9" /></label>
        <select name="stage" defaultValue={sp.stage ?? ""} className="input"><option value="">All stages</option>{STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
        <select name="city" defaultValue={sp.city ?? ""} className="input"><option value="">All cities</option>{cities.map((c) => <option key={c.v} value={c.v}>{c.v} ({c.n})</option>)}</select>
        <select name="industry" defaultValue={sp.industry ?? ""} className="input"><option value="">All industries</option>{industries.map((c) => <option key={c.v} value={c.v}>{c.v} ({c.n})</option>)}</select>
        <button className="btn-soft">Filter</button>
      </form>

      <div className="mb-4 flex gap-2 overflow-x-auto">
        {[["", "Everyone"], ["mine", "Mine"], ["pool", "Unclaimed"], ["hero", "Hero five"]].map(([v, l]) => (
          <Link key={v} href={qs({ view: v || (board ? "board" : undefined) })} className={`chip shrink-0 py-1.5 ${(sp.view ?? "") === v ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>{v === "hero" && <Star size={12} />}{l}</Link>
        ))}
        {me.role !== "member" && team.filter((t) => t.role !== "owner").map((t) => (
          <Link key={t.user_id} href={qs({ owner: sp.owner === t.user_id ? undefined : t.user_id })} className={`chip shrink-0 py-1.5 ${sp.owner === t.user_id ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>{t.full_name.split(" ")[0]}</Link>
        ))}
      </div>

      {rows.length === 0 ? <Empty>No prospects match. Try another filter, or add one.</Empty> : board ? (
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0">
          {STAGES.map((s) => {
            const col = rows.filter((r) => r.stage === s.key);
            return (
              <div key={s.key} className="w-64 shrink-0 snap-start">
                <div className="mb-2 flex items-center justify-between px-1"><StageBadge stage={s.key} /><span className="text-xs text-zinc-500">{col.length}</span></div>
                <div className="space-y-2">
                  {col.slice(0, 60).map((r) => <Card key={r.id} r={r} />)}
                  {col.length > 60 && <Link href={qs({ view: undefined, stage: s.key })} className="block text-center text-xs text-zinc-500">See all {col.length}</Link>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <>
          <div className="card divide-y divide-line overflow-hidden">
            {rows.map((r) => (
              <div key={r.id} className="flex items-center gap-3 px-3 py-3 hover:bg-white/[.03] md:px-4">
                <Link href={`/prospects/${r.id}`} className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {r.is_hero && <Star size={14} className="shrink-0 fill-amber-300 text-amber-300" />}
                    <span className="truncate font-medium">{r.company}</span>
                    {r.fit_class ? <span className="hidden text-[11px] text-amber-300/80 sm:inline">{"★".repeat(r.fit_class)}</span> : null}
                  </div>
                  <div className="truncate text-xs text-zinc-500">{[r.domain, r.city, r.industry].filter(Boolean).join(" · ")}{r.n_emails ? "" : " · no email yet"}</div>
                </Link>
                <div className="hidden sm:block">{r.do_not_contact ? <span className="chip bg-rose-500/15 text-rose-300">Do not contact</span> : <StageBadge stage={r.stage as Stage} />}</div>
                <div className="w-24 shrink-0 text-right">
                  {r.owner_id ? <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400"><Avatar name={r.owner_name} color={r.owner_color} size={22} /><span className="hidden md:inline">{r.owner_name.split(" ")[0]}</span></span> : <ClaimButton id={r.id} />}
                </div>
                <span className="hidden w-16 shrink-0 text-right text-[11px] text-zinc-500 lg:block">{ago(r.updated_at)}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex justify-center gap-2">
            {page > 1 && <Link className="btn-ghost" href={qs({ page: String(page - 1) })}>Previous</Link>}
            {rows.length === per && <Link className="btn-ghost" href={qs({ page: String(page + 1) })}>Next</Link>}
          </div>
        </>
      )}
    </div>
  );
}

function Card({ r }: { r: any }) {
  return (
    <Link href={`/prospects/${r.id}`} className="card block p-3 transition hover:border-brand/40">
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium leading-tight">{r.company}</span>
        {r.is_hero && <Star size={13} className="shrink-0 fill-amber-300 text-amber-300" />}
      </div>
      <div className="mt-1 text-[11px] text-zinc-500">{[r.city, r.industry].filter(Boolean).join(" · ")}</div>
      <div className="mt-2 flex items-center justify-between">
        {r.owner_id ? <Avatar name={r.owner_name} color={r.owner_color} size={20} /> : <span className="text-[11px] text-zinc-500">Unclaimed</span>}
        <span className="text-[10px] text-zinc-600">{ago(r.updated_at)}</span>
      </div>
    </Link>
  );
}
