import type { Metadata } from "next";

export const metadata: Metadata = { title: "Standouta client portal", robots: { index: false, follow: false } };

export default function PortalRoot({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-[#e8e9e3] text-[#20211f] [color-scheme:light]">{children}</div>;
}
