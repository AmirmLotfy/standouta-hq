import Link from "next/link";
import { Settings2, FileText, Receipt, FileSignature, Search } from "lucide-react";
import { getMe, isLead } from "@/lib/me";
import { q } from "@/lib/db";
import { PageHead, Empty } from "@/components/ui";
import { NewDoc } from "@/components/new-doc";
import { templateLists } from "@/lib/biz";
import { totals, fmtMoney, STATUS_LABEL, STATUS_TONE, type Doc, type DocStatus } from "@/lib/docs";

export const dynamic = "force-dynamic";

const TABS = [["all", "All"], ["quote", "Quotes"], ["invoice", "Invoices"], ["contract", "Contracts"]] as const;
const ICON = { quote: FileText, invoice: Receipt, contract: FileSignature };

export default async function Docs({ searchParams }: { searchParams: Promise<{ kind?: string; status?: string; q?: string }> }) {
  const me = await getMe();
  const sp = await searchParams;
  const kind = ["quote", "invoice", "contract"].includes(sp.kind ?? "") ? sp.kind! : "all";
  const status = sp.status ?? "";
  const needle = (sp.q ?? "").trim().toLowerCase();
  const scope = isLead(me.role) ? "true" : `(d.created_by = $1 or c.account_manager_id = $1 or c.account_manager_id is null)`;
  const [rows, clients, prospects, fx] = await Promise.all([
    q<Doc & { client_name: string | null }>(`select d.*, c.name client_name from docs d left join clients c on c.id = d.client_id where not d.is_template and ${scope} order by d.updated_at desc limit 400`, isLead(me.role) ? [] : [me.user_id]),
    q<{ id: string; name: string }>("select id, name from clients where status <> 'past' order by name"),
    q<{ id: string; company: string }>("select id, company from prospects where stage in ('replied','meeting','proposal','won') and id not in (select prospect_id from clients where prospect_id is not null) order by company"),
    q<{ value: Record<string, number> }>("select value from settings where key = 'fx_to_sar'"),
  ]);
  const { templates, contractTemplates } = await templateLists();
  const toSar = (v: number, cur: string) => v * ((fx[0]?.value ?? { SAR: 1 })[cur] ?? 1);
  const today = new Date().toISOString().slice(0, 10);
  const open = rows.filter((d) => d.kind === "invoice" && ["sent", "viewed", "partial"].includes(d.status));
  const outstanding = open.reduce((a, d) => a + toSar(totals(d).total - Number(d.paid_amount), d.currency), 0);
  const overdue = open.filter((d) => d.due_date && d.due_date.slice(0, 10) < today);
  const waiting = rows.filter((d) => d.kind === "quote" && ["sent", "viewed"].includes(d.status));
  const pipeline = waiting.reduce((a, d) => a + toSar(totals(d).total, d.currency), 0);
  const unsigned = rows.filter((d) => d.kind === "contract" && ["sent", "viewed"].includes(d.status));

  const list = rows.filter((d) => (kind === "all" || d.kind === kind) && (!status || (status === "approval" ? d.approval_status === "pending" : status === "overdue" ? overdue.includes(d) : status === "open" ? ["sent", "viewed", "partial"].includes(d.status) : d.status === status))
    && (!needle || [d.number, d.title, d.client_name].some((x) => x?.toLowerCase().includes(needle))));
  const href = (patch: Record<string, string>) => { const u = new URLSearchParams({ ...(kind !== "all" ? { kind } : {}), ...(status ? { status } : {}), ...(needle ? { q: needle } : {}), ...patch }); for (const [k, v] of [...u]) if (!v || v === "all") u.delete(k); return `/docs${u.size ? `?${u}` : ""}`; };

  return (
    <div className="space-y-5">
      <PageHead title="Documents" sub="Quotes, invoices and contracts. Issued by Frameless, the company behind Standouta."
        actions={<>{isLead(me.role) && <Link href="/docs/settings" className="btn-ghost"><Settings2 size={15} /> Prices & templates</Link>}{isLead(me.role) && <NewDoc clients={clients} prospects={prospects} templates={templates} contractTemplates={contractTemplates} />}</>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile href={href({ kind: "invoice", status: "open" })} label="Waiting to be paid" value={fmtMoney(Math.round(outstanding), "SAR")} sub={`${open.length} invoice${open.length === 1 ? "" : "s"}`} />
        <Tile href={href({ kind: "invoice", status: "overdue" })} label="Overdue" value={String(overdue.length)} sub={overdue.length ? fmtMoney(Math.round(overdue.reduce((a, d) => a + toSar(totals(d).total - Number(d.paid_amount), d.currency), 0)), "SAR") : "Nothing late"} tone={overdue.length ? "coral" : undefined} />
        <Tile href={href({ kind: "quote", status: "open" })} label="Quotes out" value={String(waiting.length)} sub={fmtMoney(Math.round(pipeline), "SAR")} />
        <Tile href={href({ kind: "contract", status: "open" })} label="Waiting for signature" value={String(unsigned.length)} sub={unsigned.length ? "Contracts sent" : "All signed"} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-full border border-line p-1">
          {TABS.map(([k, l]) => <Link key={k} href={href({ kind: k, status: "" })} className={`rounded-full px-3.5 py-1.5 text-sm ${kind === k ? "bg-mineral text-[#20211f]" : "text-zinc-400 hover:text-mineral"}`}>{l}</Link>)}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[["", "Any status"], ["approval", `Needs Amir's approval${rows.filter((d) => d.approval_status === "pending").length ? ` · ${rows.filter((d) => d.approval_status === "pending").length}` : ""}`], ["draft", "Drafts"], ["open", "Sent, waiting"], ["accepted", "Accepted"], ["signed", "Signed"], ["paid", "Paid"], ["overdue", "Overdue"]].map(([v, l]) => (
            <Link key={v} href={href({ status: v })} className={`chip py-1.5 ${status === v ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400 hover:text-zinc-200"}`}>{l}</Link>
          ))}
        </div>
        <form className="relative ml-auto min-w-[200px] flex-1 sm:max-w-xs">
          {kind !== "all" && <input type="hidden" name="kind" value={kind} />}{status && <input type="hidden" name="status" value={status} />}
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input name="q" defaultValue={needle} placeholder="Number, title or client" className="input rounded-full pl-10" />
        </form>
      </div>

      <div className="card overflow-hidden">
        {list.length === 0 ? <Empty>{rows.length ? "Nothing matches." : "No documents yet. Create a quote for a client, and the contract and invoices follow from it in one click."}</Empty> : (
          <div className="divide-y divide-line">
            {list.map((d) => {
              const I = ICON[d.kind];
              const t = totals(d);
              const late = overdue.includes(d);
              return (
                <Link key={d.id} href={`/docs/${d.id}`} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-white/[.025]">
                  <I size={18} className="shrink-0 text-zinc-500" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium" dir="auto">{d.title}</div>
                    <div className="truncate text-xs text-zinc-500">{d.number} · {d.client_name ?? "No client"}{d.due_date && d.kind !== "contract" ? ` · ${d.kind === "invoice" ? "due" : "valid to"} ${new Date(d.due_date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}{d.view_count > 0 && ["sent", "viewed"].includes(d.status) ? ` · opened ${d.view_count}×` : ""}</div>
                  </div>
                  {d.kind !== "contract" && <span className="hidden text-sm tabular-nums sm:block">{fmtMoney(t.total, d.currency)}</span>}
                  {d.approval_status === "pending" && <span className="chip shrink-0 bg-blue/15 py-0.5 text-[11px] text-blue">Needs approval</span>}
                  <span className={`chip shrink-0 py-0.5 text-[11px] ${late ? "bg-coral/15 text-coral" : STATUS_TONE[d.status as DocStatus]}`}>{late ? "Overdue" : STATUS_LABEL[d.status as DocStatus]}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function Tile({ href, label, value, sub, tone }: { href: string; label: string; value: string; sub: string; tone?: "coral" }) {
  return (
    <Link href={href} className="card block p-4 transition hover:border-zinc-500">
      <div className="text-xs uppercase tracking-[.08em] text-zinc-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${tone === "coral" ? "text-coral" : ""}`}>{value}</div>
      <div className="text-xs text-zinc-500">{sub}</div>
    </Link>
  );
}
