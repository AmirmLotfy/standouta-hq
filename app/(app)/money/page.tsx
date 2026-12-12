import Link from "next/link";
import { getMe, isLead } from "@/lib/me";
import { q, one } from "@/lib/db";
import { members, settings } from "@/lib/data";
import { saveQuarter, addMoney } from "@/app/actions";
import { PageHead, Section, Avatar, Bar, Empty } from "@/components/ui";
import { money, day } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Money({ searchParams }: { searchParams: Promise<{ y?: string; q?: string }> }) {
  const me = await getMe();
  const sp = await searchParams;
  const now = new Date();
  const year = Number(sp.y ?? now.getFullYear());
  const quarter = Number(sp.q ?? Math.floor(now.getMonth() / 3) + 1);
  const [k, team, cfg] = await Promise.all([one("select * from kpi_quarters where year = $1 and quarter = $2", [year, quarter]), members(), settings()]);
  const cur = k?.currency ?? "SAR";
  const fx = (c: string) => (cfg.fx[c] ?? 1) / (cfg.fx[cur] ?? 1);
  const [entries, shares, wins, projects] = await Promise.all([
    q(`select m.*, p.name project from money_entries m left join projects p on p.id = m.project_id
       where extract(year from occurred_on) = $1 and extract(quarter from occurred_on) = $2 order by occurred_on desc`, [year, quarter]),
    k ? q("select * from profit_shares where quarter_id = $1", [k.id]) : Promise.resolve([]),
    one<{ n: number }>(`select count(*)::int n from activities where kind = 'won' and extract(year from created_at) = $1 and extract(quarter from created_at) = $2`, [year, quarter]),
    q("select id, name from projects order by created_at desc limit 100"),
  ]);
  const revenue = entries.filter((e) => e.kind === "revenue").reduce((a, e) => a + Number(e.amount) * fx(e.currency), 0);
  const expenses = entries.filter((e) => e.kind === "expense").reduce((a, e) => a + Number(e.amount) * fx(e.currency), 0);
  const profit = revenue - expenses;
  const shareOf = (id: string) => Number(shares.find((s) => s.member_id === id)?.pct ?? 0);
  const prev = quarter === 1 ? `?y=${year - 1}&q=4` : `?y=${year}&q=${quarter - 1}`;
  const next = quarter === 4 ? `?y=${year + 1}&q=1` : `?y=${year}&q=${quarter + 1}`;

  return (
    <div className="space-y-5">
      <PageHead title={`Q${quarter} ${year}`} sub="Quarterly money targets and how profit is shared." actions={<><Link href={`/money${prev}`} className="btn-ghost">Previous</Link><Link href={`/money${next}`} className="btn-ghost">Next</Link></>} />
      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Revenue" value={money(revenue, cur)} target={k ? money(k.revenue_target, cur) : undefined} pct={k ? revenue / Number(k.revenue_target || 1) : 0} />
        <Stat label="Profit" value={money(profit, cur)} target={k ? money(k.profit_target, cur) : undefined} pct={k ? profit / Number(k.profit_target || 1) : 0} />
        <Stat label="Expenses" value={money(expenses, cur)} />
        <Stat label="Deals won" value={String(wins?.n ?? 0)} target={k ? String(k.deals_target) : undefined} pct={k ? (wins?.n ?? 0) / (k.deals_target || 1) : 0} />
      </div>

      <Section title="Profit share">
        {team.length === 0 ? <Empty>No team yet.</Empty> : (
          <div className="space-y-3">
            {team.map((t) => {
              const pct = shareOf(t.user_id);
              return (
                <div key={t.user_id} className="flex items-center gap-3">
                  <Avatar name={t.full_name} color={t.color} />
                  <div className="flex-1"><div className="flex justify-between text-sm"><span>{t.full_name}</span><span className="tabular-nums">{pct}% · {money(Math.max(0, profit) * pct / 100, cur)}</span></div><Bar value={pct} max={100} color={t.color} /></div>
                </div>
              );
            })}
            <p className="text-[11px] text-zinc-500">Shares apply to this quarter's profit so far. Amounts are estimates until the quarter closes.</p>
          </div>
        )}
      </Section>

      {me.role === "owner" && (
        <Section title="Set targets and shares">
          <form action={saveQuarter} className="grid gap-3 md:grid-cols-4">
            <input type="hidden" name="year" value={year} /><input type="hidden" name="quarter" value={quarter} />
            <div><label className="label">Currency</label><select name="currency" defaultValue={cur} className="input"><option>SAR</option><option>EGP</option><option>USD</option></select></div>
            <div><label className="label">Revenue target</label><input name="revenue_target" type="number" defaultValue={k?.revenue_target ?? ""} className="input" /></div>
            <div><label className="label">Profit target</label><input name="profit_target" type="number" defaultValue={k?.profit_target ?? ""} className="input" /></div>
            <div><label className="label">Deals target</label><input name="deals_target" type="number" defaultValue={k?.deals_target ?? ""} className="input" /></div>
            {team.map((t) => <div key={t.user_id}><label className="label">{t.full_name} %</label><input name={`share_${t.user_id}`} type="number" step="0.5" min="0" max="100" defaultValue={shareOf(t.user_id) || ""} className="input" /></div>)}
            <div className="md:col-span-4"><label className="label">Notes</label><input name="notes" defaultValue={k?.notes ?? ""} className="input" placeholder="e.g. shares paid out at quarter end after expenses" /></div>
            <button className="btn-primary md:col-span-4">Save quarter</button>
          </form>
        </Section>
      )}

      <Section title="Money in and out">
        {isLead(me.role) && (
          <form action={addMoney} className="mb-4 grid gap-2 md:grid-cols-6">
            <select name="kind" className="input"><option value="revenue">Money in</option><option value="expense">Money out</option></select>
            <input name="amount" type="number" step="0.01" placeholder="Amount" className="input" required />
            <select name="currency" className="input"><option>SAR</option><option>EGP</option><option>USD</option></select>
            <input name="occurred_on" type="date" className="input" />
            <select name="project_id" className="input"><option value="">Project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <input name="note" placeholder="Note" className="input" />
            <button className="btn-soft md:col-span-6">Record</button>
          </form>
        )}
        {entries.length === 0 ? <Empty>Nothing recorded this quarter.</Empty> : (
          <div className="divide-y divide-line">{entries.map((e) => (
            <div key={e.id} className="flex justify-between gap-3 py-2 text-sm"><span className="min-w-0 truncate">{day(e.occurred_on)} · {e.note ?? e.project ?? (e.kind === "revenue" ? "Money in" : "Money out")}</span><span className={`tabular-nums ${e.kind === "revenue" ? "text-emerald-300" : "text-rose-300"}`}>{e.kind === "revenue" ? "+" : "-"}{money(e.amount, e.currency)}</span></div>
          ))}</div>
        )}
      </Section>
    </div>
  );
}
function Stat({ label, value, target, pct = 0 }: { label: string; value: string; target?: string; pct?: number }) {
  return (
    <div className="card p-4">
      <div className="text-xs text-zinc-400">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>
      {target && <><div className="mb-1 mt-1 text-[11px] text-zinc-500">Target {target}</div><Bar value={Math.max(0, pct)} max={1} /></>}
    </div>
  );
}
