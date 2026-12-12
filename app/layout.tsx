import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Alexandria } from "next/font/google";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const alexandria = Alexandria({ subsets: ["arabic", "latin"], variable: "--font-alexandria", display: "swap" });

export const metadata: Metadata = {
  title: "Standouta HQ",
  description: "Prospecting, clients and team work for Standouta",
  applicationName: "Standouta HQ",
  appleWebApp: { capable: true, title: "Standouta", statusBarStyle: "black-translucent" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192" }], apple: "/apple-touch-icon.png" },
};
export const viewport: Viewport = { themeColor: "#141513", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${bricolage.variable} ${alexandria.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
