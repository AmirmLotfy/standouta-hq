import { Wordmark, Mark } from "@/components/brand";
import { T, KIND_LABEL, totals, lineTotal, fmtMoney, fmtDate, MILESTONE_AR, type Doc, type Company, type DocClient, type DocItem } from "@/lib/docs";

/**
 * The document as the client sees it: quotes, invoices and contracts, in English or Arabic.
 * Pure markup, so the editor preview, the client link, the portal and the PDF all print the same page.
 */
export type PaperDoc = Pick<Doc, "kind" | "number" | "title" | "language" | "currency" | "intro" | "items" | "discount" | "vat_pct" | "milestones" | "timeline" | "terms" | "body" | "issue_date" | "due_date" | "status" | "accepted_at" | "accepted_name" | "accepted_title" | "paid_amount">;

const INK = "text-[#20211f]", MUTED = "text-[#6d6e67]", LINE = "border-[#e2e3dc]";

export function DocPaper({ doc, company, client, optionalPicker }: { doc: PaperDoc; company: Company; client: DocClient | null; optionalPicker?: (i: number, item: DocItem) => React.ReactNode }) {
  const lang = doc.language;
  const t = T[lang];
  const ar = lang === "ar";
  const tot = totals(doc);
  const money = (v: number) => fmtMoney(v, doc.currency, lang);
  const core = doc.items.map((it, i) => ({ it, i })).filter(({ it }) => !it.optional);
  const extras = doc.items.map((it, i) => ({ it, i })).filter(({ it }) => it.optional);
  const balance = Math.max(0, tot.total - Number(doc.paid_amount || 0));

  return (
    <article dir={ar ? "rtl" : "ltr"} lang={lang} className={`doc-paper mx-auto w-full max-w-[820px] bg-white ${INK} shadow-[0_1px_0_#0001,0_20px_60px_-20px_#0006] print:max-w-none print:shadow-none ${ar ? "font-[family-name:var(--font-alexandria)]" : ""}`}>
      <div className="h-2 bg-[#e5f06a]" />
      <div className="px-6 py-8 sm:px-12 sm:py-10">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div className="flex items-center gap-3">
            <Mark className="h-10 w-10" />
            <div><Wordmark className="h-5 w-auto" /><div className={`mt-1 text-xs ${MUTED}`}>{ar ? company.legal_name_ar || company.legal_name : company.legal_name}{company.website ? ` · ${company.website}` : ""}</div></div>
          </div>
          <div className={ar ? "text-left" : "text-right"}>
            <div className="text-[11px] font-semibold uppercase tracking-[.18em] text-[#8a8b83]">{ar ? KIND_LABEL[doc.kind].ar : KIND_LABEL[doc.kind].en}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{doc.number}</div>
            <StatusStamp doc={doc} />
          </div>
        </header>

        <h1 className="mt-10 text-[28px] font-semibold leading-tight sm:text-[34px]">{doc.title}</h1>

        <section className={`mt-6 grid gap-6 border-t ${LINE} pt-5 text-sm sm:grid-cols-2`}>
          <div className="min-w-0">
            <Label>{t.billedTo}</Label>
            {client ? (
              <div className="space-y-0.5 break-words">
                <div className="font-semibold">{client.legal_name || client.name}</div>
                {client.contact && <div>{client.contact}</div>}
                {(client.address || client.city) && <div className={MUTED}>{[client.address, client.city].filter(Boolean).join(", ")}</div>}
                {client.vat_number && <div className={MUTED}>{t.vatNo} {client.vat_number}</div>}
                {client.cr_number && <div className={MUTED}>{t.crNo} {client.cr_number}</div>}
              </div>
            ) : <div className={MUTED}>—</div>}
          </div>
          <div className="min-w-0">
            <Label>{t.from}</Label>
            <div className="space-y-0.5 break-words">
              <div className="font-semibold">{company.brand} · {ar ? company.legal_name_ar || company.legal_name : company.legal_name}</div>
              {company.address && <div className={MUTED}>{company.address}</div>}
              {company.email && <div className={MUTED}>{company.email}</div>}
              {company.tax_number && <div className={MUTED}>{t.vatNo} {company.tax_number}</div>}
            </div>
          </div>
        </section>
        <section className="mt-5 flex flex-wrap gap-x-8 gap-y-3 rounded-xl bg-[#f3f4ee] px-5 py-3.5 text-sm">
          <Fact k={t.issued} v={fmtDate(doc.issue_date, lang)} />
          {doc.due_date && doc.kind !== "contract" && <Fact k={doc.kind === "invoice" ? t.due : t.validUntil} v={fmtDate(doc.due_date, lang)} />}
          {doc.kind !== "contract" && <Fact k={t.total} v={money(tot.total)} strong />}
        </section>

        {doc.intro && <p className="mt-6 whitespace-pre-line text-[15px] leading-7">{doc.intro}</p>}

        {doc.kind === "contract" ? (
          <ContractBody body={doc.body ?? ""} />
        ) : (
          <>
            <table className="mt-8 w-full text-sm">
              <thead>
                <tr className={`border-b-2 border-[#20211f] text-[11px] uppercase tracking-[.12em] ${MUTED}`}>
                  <th className="py-2 text-start font-semibold">{t.item}</th>
                  <th className="w-14 py-2 text-center font-semibold">{t.qty}</th>
                  <th className="hidden w-32 py-2 text-end font-semibold sm:table-cell">{t.price}</th>
                  <th className="w-32 py-2 text-end font-semibold">{t.amount}</th>
                </tr>
              </thead>
              <tbody>
                {core.map(({ it, i }) => <ItemRow key={i} it={it} money={money} t={t} />)}
              </tbody>
            </table>

            {extras.length > 0 && (
              <div className={`mt-6 rounded-xl border ${LINE} bg-[#f7f7f3] p-4`}>
                <div className="flex items-baseline justify-between gap-3"><Label>{t.optional}</Label>{optionalPicker && <span className={`text-xs ${MUTED}`}>{t.optionalHint}</span>}</div>
                <div className="mt-2 divide-y divide-[#e2e3dc]">
                  {extras.map(({ it, i }) => (
                    <div key={i} className="flex items-start gap-3 py-2.5 text-sm">
                      {optionalPicker ? optionalPicker(i, it) : <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border ${it.selected ? "border-[#20211f] bg-[#20211f] text-white" : "border-[#b9bab2]"}`}>{it.selected ? "✓" : ""}</span>}
                      <div className="min-w-0 flex-1"><div className="font-medium">{it.name}</div>{it.description && <div className={`mt-0.5 whitespace-pre-line text-xs leading-5 ${MUTED}`}>{it.description}</div>}</div>
                      <div className="shrink-0 tabular-nums">{money(lineTotal(it))}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <dl className="w-full max-w-xs space-y-1.5 text-sm">
                <Sum k={t.subtotal} v={money(tot.subtotal)} />
                {tot.discount > 0 && <Sum k={t.discount} v={`− ${money(tot.discount)}`} />}
                {Number(doc.vat_pct) > 0 && <Sum k={`${t.vat} ${doc.vat_pct}%`} v={money(tot.vat)} />}
                <div className="flex items-baseline justify-between border-t-2 border-[#20211f] pt-2 text-lg font-semibold"><dt>{t.total}</dt><dd className="tabular-nums">{money(tot.total)}</dd></div>
                {doc.kind === "invoice" && Number(doc.paid_amount) > 0 && <><Sum k={t.paid} v={money(Number(doc.paid_amount))} /><Sum k={t.balance} v={money(balance)} strong /></>}
              </dl>
            </div>
          </>
        )}

        {doc.kind === "quote" && doc.timeline?.length > 0 && (
          <section className="mt-10 break-inside-avoid">
            <H2>{t.timeline}</H2>
            <ol className="mt-3 space-y-3">
              {doc.timeline.map((p, i) => (
                <li key={i} className="flex gap-4 text-sm">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#e5f06a] text-xs font-semibold">{i + 1}</span>
                  <div className="flex-1 border-b border-[#eeeee8] pb-3"><div className="flex flex-wrap justify-between gap-2 font-medium"><span>{p.phase}</span>{p.duration && <span className={MUTED}>{p.duration}</span>}</div>{p.details && <p className={`mt-0.5 ${MUTED}`}>{p.details}</p>}</div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {doc.kind !== "invoice" && doc.milestones?.length > 0 && (
          <section className="mt-10 break-inside-avoid">
            <H2>{t.schedule}</H2>
            <div className={`mt-3 overflow-hidden rounded-xl border ${LINE}`}>
              {doc.milestones.map((m, i) => (
                <div key={i} className={`flex items-center gap-4 px-4 py-3 text-sm ${i ? `border-t ${LINE}` : ""}`}>
                  <span className="w-12 font-semibold tabular-nums">{m.pct}%</span>
                  <span className="flex-1">{ar ? MILESTONE_AR[m.label] ?? m.label : m.label}{m.due ? <span className={MUTED}> · {m.due}</span> : null}</span>
                  {doc.kind === "quote" && <span className="tabular-nums">{money(Math.round(tot.total * m.pct) / 100)}</span>}
                </div>
              ))}
            </div>
          </section>
        )}

        {doc.terms && doc.kind !== "contract" && (
          <section className="mt-10 break-inside-avoid">
            <H2>{t.terms}</H2>
            <ul className={`mt-3 space-y-1.5 text-sm ${MUTED}`}>{doc.terms.split("\n").map((l) => l.trim()).filter(Boolean).map((l, i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#20211f]" />{l.replace(/^[-•*]\s*/, "")}</li>)}</ul>
          </section>
        )}

        {doc.kind === "invoice" && company.payment_details && (
          <section className="mt-10 break-inside-avoid rounded-xl bg-[#f3f4ee] p-5">
            <H2>{t.paymentDetails}</H2>
            <p className="mt-2 whitespace-pre-line text-sm leading-6">{company.payment_details}</p>
            <p className={`mt-2 text-xs ${MUTED}`}>{ar ? `يُرجى ذكر الرقم ${doc.number} عند التحويل.` : `Please mention ${doc.number} with your payment.`}</p>
          </section>
        )}

        {doc.accepted_at && (
          <section className={`mt-10 rounded-xl border-2 border-[#20211f] p-5 text-sm break-inside-avoid`}>
            <div className="font-semibold">{doc.kind === "contract" ? t.signedBy : t.acceptedBy}: {doc.accepted_name}{doc.accepted_title ? `, ${doc.accepted_title}` : ""}</div>
            <div className={MUTED}>{fmtDate(doc.accepted_at, lang)} · {new Date(doc.accepted_at).toISOString().slice(11, 16)} UTC</div>
          </section>
        )}

        <footer className={`mt-12 flex flex-wrap justify-between gap-2 border-t ${LINE} pt-4 text-[11px] ${MUTED}`}>
          <span>{company.brand} {ar ? "علامة مملوكة لشركة" : "is a brand of"} {ar ? company.legal_name_ar || company.legal_name : company.legal_name}{company.country ? `, ${company.country}` : ""}{company.cr_number ? ` · ${t.crNo} ${company.cr_number}` : ""}</span>
          <span className="tabular-nums">{doc.number}</span>
        </footer>
      </div>
    </article>
  );
}

function ItemRow({ it, money, t }: { it: DocItem; money: (v: number) => string; t: (typeof T)["en"] | (typeof T)["ar"] }) {
  return (
    <tr className="border-b border-[#eeeee8] align-top">
      <td className="py-3 pe-4">
        <div className="font-medium">{it.name || "—"}</div>
        {it.description && <div className="mt-0.5 whitespace-pre-line text-xs leading-5 text-[#6d6e67]">{it.description}</div>}
        {Number(it.discount_pct) > 0 && <div className="mt-0.5 text-xs text-[#6d6e67]">{it.discount_pct}% {t.off}</div>}
      </td>
      <td className="py-3 text-center tabular-nums">{it.qty}{it.unit && it.unit !== "project" ? <div className="text-[10px] text-[#8a8b83]">{it.unit}</div> : null}</td>
      <td className="hidden py-3 text-end tabular-nums sm:table-cell">{money(Number(it.price))}</td>
      <td className="py-3 text-end font-medium tabular-nums">{money(lineTotal(it))}</td>
    </tr>
  );
}

function StatusStamp({ doc }: { doc: PaperDoc }) {
  const ar = doc.language === "ar";
  const map: Record<string, [string, string]> = { paid: ["Paid", "مدفوعة"], accepted: ["Accepted", "مقبول"], signed: ["Signed", "موقّعة"], partial: ["Part paid", "مدفوعة جزئيًا"], void: ["Void", "ملغاة"], declined: ["Declined", "مرفوض"] };
  const s = map[doc.status];
  if (!s) return null;
  return <div className="mt-2 inline-block rounded-full border-2 border-[#20211f] px-3 py-0.5 text-xs font-bold uppercase tracking-wider">{ar ? s[1] : s[0]}</div>;
}

const Label = ({ children }: { children: React.ReactNode }) => <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[.14em] text-[#8a8b83]">{children}</div>;
const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="text-[13px] font-semibold uppercase tracking-[.16em]">{children}</h2>;
const Fact = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => <div><div className="text-[10px] font-semibold uppercase tracking-[.14em] text-[#8a8b83]">{k}</div><div className={`whitespace-nowrap tabular-nums ${strong ? "text-base font-semibold" : ""}`}>{v}</div></div>;
const Sum = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => <div className={`flex items-baseline justify-between ${strong ? "font-semibold" : ""}`}><dt className="text-[#6d6e67]">{k}</dt><dd className="tabular-nums">{v}</dd></div>;

/** Light markdown for contracts: # and ## headings, "- " lists, paragraphs, **bold**. */
export function ContractBody({ body }: { body: string }) {
  const blocks = body.replace(/\r/g, "").split(/\n{2,}/);
  return (
    <div className="mt-6 space-y-4 text-[14.5px] leading-7">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (/^#\s/.test(b)) return <h2 key={i} className="pt-2 text-xl font-semibold">{inline(b.replace(/^#\s+/, ""))}</h2>;
        if (/^##\s/.test(b)) return <div key={i} className="break-inside-avoid"><h3 className="pt-3 text-[15px] font-semibold">{inline(lines[0].replace(/^##\s+/, ""))}</h3>{lines.slice(1).length > 0 && <Para lines={lines.slice(1)} />}</div>;
        return <Para key={i} lines={lines} />;
      })}
    </div>
  );
}
function Para({ lines }: { lines: string[] }) {
  if (lines.every((l) => /^\s*[-•]\s/.test(l) || !l.trim())) return <ul className="space-y-1 ps-5">{lines.filter((l) => l.trim()).map((l, i) => <li key={i} className="list-disc">{inline(l.replace(/^\s*[-•]\s/, ""))}</li>)}</ul>;
  return <p className="whitespace-pre-line">{lines.map((l, i) => <span key={i}>{/^\s*[-•]\s/.test(l) ? "• " : ""}{inline(l.replace(/^\s*[-•]\s/, ""))}{i < lines.length - 1 ? "\n" : ""}</span>)}</p>;
}
function inline(s: string) {
  const parts = s.split(/(\*\*[^*]+\*\*|\{\{[a-z_]+\}\})/g);
  return parts.map((p, i) => p.startsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : /^\{\{/.test(p) ? <mark key={i} className="rounded bg-[#f08472]/25 px-1 text-[#9a3a2c]">{p}</mark> : p);
}
