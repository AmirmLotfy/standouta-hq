"use client";
import { useTransition } from "react";
import { setDocStatus } from "@/app/actions";
const TONE: Record<string, string> = { draft: "text-zinc-400", sent: "text-sky-300", accepted: "text-emerald-300", signed: "text-emerald-300", rejected: "text-rose-300", cancelled: "text-rose-300" };
export function DocStatus({ table, id, status, options }: { table: "quotes" | "contracts"; id: string; status: string; options: string[] }) {
  const [p, start] = useTransition();
  return (
    <select disabled={p} defaultValue={status} onChange={(e) => start(() => setDocStatus(table, id, e.target.value))} className={`input w-auto py-1 text-xs capitalize ${TONE[status] ?? ""}`}>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}
