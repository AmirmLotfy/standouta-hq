// Shared shapes and maths for quotes, invoices and contracts. Safe to import on the server and in the browser.

export type DocKind = "quote" | "invoice" | "contract";
export type Lang = "en" | "ar";
export type DocStatus = "draft" | "sent" | "viewed" | "accepted" | "declined" | "signed" | "partial" | "paid" | "void";

export type DocItem = {
  name: string;
  description?: string;
  qty: number;
  unit?: string;
  price: number;
  discount_pct?: number;
  optional?: boolean;   // an add-on the client can tick when accepting a quote
  selected?: boolean;   // for optional items: whether it's included
};
export type Milestone = { label: string; pct: number; due?: string };
export type Phase = { phase: string; duration?: string; details?: string };

export type Doc = {
  id: string; kind: DocKind; number: string; client_id: string | null; prospect_id: string | null; project_id: string | null; parent_id: string | null;
  title: string; language: Lang; currency: string; intro: string | null; items: DocItem[]; discount: number; vat_pct: number;
  milestones: Milestone[]; timeline: Phase[]; terms: string | null; body: string | null; issue_date: string; due_date: string | null;
  status: DocStatus; public_token: string; sent_at: string | null; first_viewed_at: string | null; last_viewed_at: string | null; view_count: number;
  accepted_at: string | null; accepted_name: string | null; accepted_title: string | null; declined_reason: string | null; paid_amount: number;
  created_by: string | null; created_at: string; updated_at: string;
  is_template?: boolean; template_name?: string | null; service?: string | null;
  approval_status?: "none" | "pending" | "approved" | "changes"; approval_requested_by?: string | null; approval_requested_at?: string | null;
  approved_by?: string | null; approved_at?: string | null; approved_hash?: string | null; approval_note?: string | null; approvals?: Record<string, string>;
};

export type Company = {
  brand: string; legal_name: string; legal_name_ar?: string; tagline?: string; country?: string; website?: string; email?: string; phone?: string;
  address?: string; tax_number?: string; cr_number?: string; payment_details?: string; quote_valid_days?: number; invoice_due_days?: number;
  default_terms?: string; default_terms_ar?: string;
};

export type DocClient = { name: string; legal_name: string | null; address: string | null; city: string | null; country: string | null; vat_number: string | null; cr_number: string | null; contact?: string | null };

export const CURRENCIES = ["SAR", "EGP", "USD", "AED"] as const;
/** VAT by client country: Saudi 15%, Egypt 14%, UAE 5%, elsewhere none. */
export const vatFor = (country?: string | null) => ({ SA: 15, EG: 14, AE: 5 } as Record<string, number>)[(country ?? "").toUpperCase()] ?? 0;
export const currencyFor = (country?: string | null) => ({ SA: "SAR", EG: "EGP", AE: "AED" } as Record<string, string>)[(country ?? "").toUpperCase()] ?? "USD";

const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const lineTotal = (i: DocItem) => n(i.qty) * n(i.price) * (1 - Math.min(100, Math.max(0, n(i.discount_pct))) / 100);
export const included = (i: DocItem) => !i.optional || !!i.selected;

export function totals(d: Pick<Doc, "items" | "discount" | "vat_pct">) {
  const items = d.items ?? [];
  const subtotal = items.filter(included).reduce((a, i) => a + lineTotal(i), 0);
  const optionalTotal = items.filter((i) => i.optional && !i.selected).reduce((a, i) => a + lineTotal(i), 0);
  const discount = Math.min(subtotal, Math.max(0, n(d.discount)));
  const taxable = subtotal - discount;
  const vat = taxable * (n(d.vat_pct) / 100);
  const total = round2(taxable + vat);
  return { subtotal: round2(subtotal), discount: round2(discount), taxable: round2(taxable), vat: round2(vat), total, optionalTotal: round2(optionalTotal) };
}
export const round2 = (x: number) => Math.round(x * 100) / 100;
export const milestoneSum = (m: Milestone[]) => round2((m ?? []).reduce((a, x) => a + n(x.pct), 0));

export function fmtMoney(v: number, cur: string, lang: Lang = "en") {
  const s = new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(v);
  if (lang === "ar") return `${s} ${({ SAR: "ر.س", EGP: "ج.م", USD: "دولار", AED: "د.إ" } as Record<string, string>)[cur] ?? cur}`;
  return `${cur} ${s}`;
}
export function fmtDate(d: string | Date | null | undefined, lang: Lang = "en") {
  if (!d) return "";
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Cairo" }).format(new Date(d));
}

export const KIND_LABEL: Record<DocKind, { en: string; ar: string; plural: string; prefix: string }> = {
  quote: { en: "Quotation", ar: "عرض سعر", plural: "Quotes", prefix: "Q" },
  invoice: { en: "Invoice", ar: "فاتورة", plural: "Invoices", prefix: "INV" },
  contract: { en: "Agreement", ar: "اتفاقية", plural: "Contracts", prefix: "C" },
};

export const STATUS_LABEL: Record<DocStatus, string> = {
  draft: "Draft", sent: "Sent", viewed: "Viewed", accepted: "Accepted", declined: "Declined", signed: "Signed", partial: "Part paid", paid: "Paid", void: "Void",
};
export const STATUS_TONE: Record<DocStatus, string> = {
  draft: "border border-zinc-700 text-zinc-400",
  sent: "border border-blue/50 text-blue",
  viewed: "bg-blue/15 text-blue",
  accepted: "bg-citron text-[#20211f]",
  signed: "bg-citron text-[#20211f]",
  paid: "bg-citron text-[#20211f]",
  partial: "bg-citron/20 text-citron",
  declined: "bg-coral/15 text-coral",
  void: "border border-zinc-800 text-zinc-600 line-through",
};

/** Words printed on documents, in both languages. */
export const T = {
  en: {
    billedTo: "Prepared for", from: "From", number: "Number", issued: "Date", validUntil: "Valid until", due: "Due date",
    item: "Item", qty: "Qty", price: "Price", amount: "Amount", subtotal: "Subtotal", discount: "Discount", vat: "VAT", total: "Total",
    optional: "Optional add-ons", optionalHint: "Tick any add-ons you'd like included.", schedule: "Payment schedule", timeline: "Timeline",
    terms: "Terms", paymentDetails: "How to pay", paid: "Paid", balance: "Balance due", vatNo: "VAT no.", crNo: "CR no.",
    accept: "Accept quote", sign: "Sign agreement", requestChanges: "Ask for changes", acceptedBy: "Accepted by", signedBy: "Signed by",
    fullName: "Your full name", yourTitle: "Your title", agree: "I have read this and I'm authorised to accept it for", download: "Download PDF",
    each: "each", included: "Included", off: "off",
  },
  ar: {
    billedTo: "مُقدَّم إلى", from: "من", number: "الرقم", issued: "التاريخ", validUntil: "صالح حتى", due: "تاريخ الاستحقاق",
    item: "البند", qty: "الكمية", price: "السعر", amount: "المبلغ", subtotal: "المجموع الفرعي", discount: "الخصم", vat: "ضريبة القيمة المضافة", total: "الإجمالي",
    optional: "إضافات اختيارية", optionalHint: "اختر الإضافات التي تريد تضمينها.", schedule: "جدول الدفعات", timeline: "الجدول الزمني",
    terms: "الشروط", paymentDetails: "طريقة الدفع", paid: "المدفوع", balance: "المتبقي", vatNo: "الرقم الضريبي", crNo: "السجل التجاري",
    accept: "قبول العرض", sign: "توقيع الاتفاقية", requestChanges: "طلب تعديلات", acceptedBy: "تم القبول من", signedBy: "تم التوقيع من",
    fullName: "الاسم الكامل", yourTitle: "المسمى الوظيفي", agree: "اطلعت على المستند ومخوّل بقبوله نيابةً عن", download: "تحميل PDF",
    each: "للوحدة", included: "مشمول", off: "خصم",
  },
} as const;

export const MILESTONE_PRESETS: { label: string; m: Milestone[] }[] = [
  { label: "50 / 50", m: [{ label: "On signing", pct: 50 }, { label: "On delivery", pct: 50 }] },
  { label: "40 / 30 / 30", m: [{ label: "On signing", pct: 40 }, { label: "On design approval", pct: 30 }, { label: "On launch", pct: 30 }] },
  { label: "100% upfront", m: [{ label: "On signing", pct: 100 }] },
  { label: "Monthly", m: [{ label: "Each month, in advance", pct: 100 }] },
];
export const MILESTONE_AR: Record<string, string> = { "On signing": "عند التوقيع", "On delivery": "عند التسليم", "On design approval": "عند اعتماد التصميم", "On launch": "عند الإطلاق", "Each month, in advance": "شهريًا مقدمًا" };

/** Fills a contract template from a quote and the client. */
export function mergeTemplate(body: string, v: Record<string, string>) {
  return body.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k) => (k in v ? v[k] : m));
}
