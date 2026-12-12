"use client";
export function PrintButton() {
  return <button onClick={() => window.print()} className="no-print fixed right-4 top-4 rounded-xl bg-zinc-900 px-4 py-2 text-sm text-white shadow-lg">Print or save as PDF</button>;
}
