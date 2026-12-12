"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Check, MessageSquareText, Loader2, X, LayoutDashboard } from "lucide-react";
import { Mark } from "@/components/brand";
import { acceptDoc, respondToDoc } from "@/app/portal-actions";
import { T, totals, lineTotal, fmtMoney, type DocItem, type DocKind, type DocStatus, type Lang } from "@/lib/docs";

export function DocClientActions(p: {
  token: string; kind: DocKind; status: DocStatus; lang: Lang; actionable: boolean; expired: boolean; staff: boolean; clientName: string;
  items: DocItem[]; vat: number; discount: number; currency: string; defaultName: string; defaultTitle: string; inPortal: boolean; autoPrint: boolean; title: string;
  children: React.ReactNode;
}) {
  const r = useRouter();
  const t = T[p.lang];
  const ar = p.lang === "ar";
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [name, setName] = useState(p.defaultName);
  const [title, setTitle] = useState(p.defaultTitle);
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<null | "accepted" | "sent">(null);
  const [changes, setChanges] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => { if (p.autoPrint) setTimeout(() => window.print(), 600); }, [p.autoPrint]);

  const optional = p.items.map((it, i) => ({ it, i })).filter(({ it }) => it.optional);
  const live = useMemo(() => totals({ items: p.items.map((it, i) => (it.optional ? { ...it, selected: sel.has(i) } : it)), discount: p.discount, vat_pct: p.vat }), [p.items, sel, p.discount, p.vat]);
  const verb = p.kind === "contract" ? t.sign : t.accept;
  const L = ar
    ? { thanks: p.kind === "contract" ? "تم التوقيع. شكرًا لكم!" : "تم قبول العرض. شكرًا لكم!", next: "وصلنا إشعار وسيتواصل معكم الفريق قريبًا بالخطوات التالية.", changesTitle: "ما التعديلات التي تريدها؟", send: "إرسال", sentMsg: "وصلتنا ملاحظاتكم وسنرد قريبًا.", decline: "رفض العرض", staffNote: "أنت تشاهد المستند كعضو في الفريق. يرى العميل هنا زر القبول.", expired: "انتهت صلاحية هذا العرض. تواصل معنا لتجديده.", portal: "البوابة", cancel: "إلغاء" }
    : { thanks: p.kind === "contract" ? "Signed. Thank you!" : "Quote accepted. Thank you!", next: "We've been notified and the team will be in touch shortly with next steps.", changesTitle: "What would you like changed?", send: "Send", sentMsg: "Got it. We'll get back to you shortly.", decline: "Decline the quote", staffNote: "You're viewing this as the team. The client sees the Accept button here.", expired: "This quote has expired. Get in touch and we'll renew it.", portal: "Portal", cancel: "Cancel" };

  return (
    <div dir={ar ? "rtl" : "ltr"}>
      <header className="sticky top-0 z-20 border-b border-black/10 bg-[#141513]/95 text-[#e8e9e3] backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-[860px] items-center gap-3 px-4 py-3">
          <Mark className="h-8 w-8" />
          <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{p.title}</div><div className="truncate text-xs text-[#9b9c94]">{p.clientName}</div></div>
          {p.inPortal && <a href="/portal" className="hidden items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-sm sm:flex"><LayoutDashboard size={14} /> {L.portal}</a>}
          <button onClick={() => window.print()} className="flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-sm hover:border-white/40"><Download size={14} /> <span className="hidden sm:inline">{t.download}</span></button>
          {p.actionable && !done && <a href="#accept" className="rounded-full bg-[#e5f06a] px-4 py-1.5 text-sm font-semibold text-[#20211f]">{verb}</a>}
        </div>
      </header>

      {p.staff && <div className="mx-auto max-w-[860px] px-4 pt-4 text-center text-sm text-[#55564f] print:hidden">{L.staffNote}</div>}
      {p.expired && <div className="mx-auto mt-4 max-w-[820px] rounded-xl bg-[#f08472]/20 px-4 py-3 text-sm text-[#7a2c20] print:hidden">{L.expired}</div>}

      <main className="mx-auto max-w-[860px] px-2 py-6 sm:px-4 sm:py-10 print:p-0">{p.children}</main>

      {p.actionable && (
        <section id="accept" className="mx-auto max-w-[820px] px-2 pb-16 sm:px-0 print:hidden">
          {done === "accepted" ? (
            <div className="rounded-2xl bg-[#20211f] p-6 text-center text-[#e8e9e3]"><div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-[#e5f06a] text-[#20211f]"><Check /></div><div className="text-lg font-semibold">{L.thanks}</div><p className="mt-1 text-sm text-[#b9bab2]">{L.next}</p></div>
          ) : (
            <div className="rounded-2xl bg-white p-5 text-[#20211f] shadow-[0_20px_60px_-25px_#0007] sm:p-7">
              <h2 className="text-xl font-semibold">{verb}</h2>
              {optional.length > 0 && (
                <div className="mt-4 rounded-xl border border-[#e2e3dc] p-3">
                  <div className="mb-2 text-sm font-medium">{t.optional}</div>
                  {optional.map(({ it, i }) => (
                    <label key={i} className="flex cursor-pointer items-start gap-3 rounded-lg px-1 py-2 hover:bg-[#f5f5f0]">
                      <input type="checkbox" checked={sel.has(i)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; })} className="mt-1 h-4 w-4 accent-[#20211f]" />
                      <span className="flex-1 text-sm"><span className="font-medium">{it.name}</span>{it.description && <span className="block text-xs text-[#6d6e67]">{it.description}</span>}</span>
                      <span className="text-sm tabular-nums">+ {fmtMoney(lineTotal(it), p.currency, p.lang)}</span>
                    </label>
                  ))}
                </div>
              )}
              {p.kind === "quote" && <div className="mt-4 flex items-baseline justify-between border-t-2 border-[#20211f] pt-3 text-lg font-semibold"><span>{t.total}</span><span className="tabular-nums">{fmtMoney(live.total, p.currency, p.lang)}</span></div>}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="block text-sm"><span className="mb-1 block text-[#6d6e67]">{t.fullName}</span><input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-[#cfd0c8] bg-white px-3 py-2.5 outline-none focus:border-[#20211f]" autoComplete="name" /></label>
                <label className="block text-sm"><span className="mb-1 block text-[#6d6e67]">{t.yourTitle}</span><input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-[#cfd0c8] bg-white px-3 py-2.5 outline-none focus:border-[#20211f]" autoComplete="organization-title" /></label>
              </div>
              <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#20211f]" /><span>{t.agree} {p.clientName}.</span></label>
              {name.trim().length > 2 && p.kind === "contract" && <div className="mt-4 rounded-xl border border-dashed border-[#b9bab2] px-4 py-3 text-2xl italic text-[#20211f] [font-family:cursive]">{name}</div>}
              {err && <p className="mt-3 text-sm text-[#b23a2a]">{err}</p>}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button disabled={pending || !agree || name.trim().length < 3} onClick={() => start(async () => { const res = await acceptDoc(p.token, { name, title, selected: [...sel], agree }); if (!res.ok) return setErr(res.error); setDone("accepted"); r.refresh(); })}
                  className="inline-flex items-center gap-2 rounded-full bg-[#20211f] px-6 py-3 font-semibold text-white disabled:opacity-40">{pending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {verb}</button>
                <button onClick={() => setChanges(true)} className="inline-flex items-center gap-2 rounded-full border border-[#cfd0c8] px-5 py-3 text-sm"><MessageSquareText size={15} /> {t.requestChanges}</button>
              </div>
            </div>
          )}
        </section>
      )}

      {changes && (
        <div className="fixed inset-0 z-50 grid place-items-end bg-black/50 sm:place-items-center print:hidden" onClick={() => setChanges(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full rounded-t-2xl bg-white p-5 text-[#20211f] sm:max-w-lg sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">{L.changesTitle}</h3><button onClick={() => setChanges(false)} aria-label={L.cancel}><X size={18} /></button></div>
            {done === "sent" ? <p className="py-4 text-sm">{L.sentMsg}</p> : (
              <>
                <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={5} dir="auto" className="w-full rounded-xl border border-[#cfd0c8] p-3 text-sm outline-none focus:border-[#20211f]" />
                {!p.inPortal && <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t.fullName} className="mt-2 w-full rounded-xl border border-[#cfd0c8] px-3 py-2 text-sm" />}
                {err && <p className="mt-2 text-sm text-[#b23a2a]">{err}</p>}
                <div className="mt-3 flex flex-wrap justify-between gap-2">
                  {p.kind === "quote" ? <button disabled={pending} onClick={() => { if (!msg.trim()) return setErr(ar ? "اكتب سبب الرفض" : "Tell us why, so we can improve."); start(async () => { const res = await respondToDoc(p.token, { kind: "decline", message: msg, name }); if (!res.ok) return setErr(res.error); setDone("sent"); r.refresh(); }); }} className="text-sm text-[#b23a2a] underline">{L.decline}</button> : <span />}
                  <button disabled={pending || !msg.trim()} onClick={() => start(async () => { const res = await respondToDoc(p.token, { kind: "changes", message: msg, name }); if (!res.ok) return setErr(res.error); setDone("sent"); })} className="rounded-full bg-[#20211f] px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{L.send}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
