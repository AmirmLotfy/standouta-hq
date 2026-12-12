export type QuoteItem = { name: string; description?: string; qty: number; price: number };
export function totals(items: QuoteItem[], discount = 0, vat = 15) {
  const subtotal = items.reduce((a, i) => a + Number(i.qty || 0) * Number(i.price || 0), 0);
  const afterDiscount = Math.max(0, subtotal - Number(discount || 0));
  const vatAmount = afterDiscount * (Number(vat || 0) / 100);
  return { subtotal, afterDiscount, vatAmount, total: afterDiscount + vatAmount };
}
