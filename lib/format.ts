export const money = (n: number | null | undefined, cur = "SAR") =>
  `${new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(Number(n ?? 0))} ${cur}`;
export const day = (d: string | Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Cairo" }).format(new Date(d)) : "";
export const dayTime = (d: string | Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" }).format(new Date(d)) : "";
export const ago = (d: string | Date | null | undefined) => {
  if (!d) return "";
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};
export const initials = (n: string) => n.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase();
export const isArabic = (s: string) => /[؀-ۿ]/.test(s);
/** Which language a piece of text is mostly written in: more Arabic letters than Latin ones means Arabic. */
export const langOf = (s: string | null | undefined): "ar" | "en" => {
  const t = s ?? "";
  const ar = (t.match(/[؀-ۿ]/g) ?? []).length;
  const la = (t.match(/[A-Za-z]/g) ?? []).length;
  return ar > la ? "ar" : "en";
};
