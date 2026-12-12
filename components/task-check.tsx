"use client";
import { useTransition } from "react";
import { Check } from "lucide-react";
import { setTaskStatus } from "@/app/actions";

export function TaskCheck({ id, done }: { id: string; done: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button aria-label={done ? "Mark as not done" : "Mark as done"} disabled={pending}
      onClick={() => start(() => setTaskStatus(id, done ? "todo" : "done"))}
      className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${done ? "border-emerald-400 bg-emerald-400/20 text-emerald-300" : "border-zinc-600 hover:border-brand"} ${pending ? "opacity-50" : ""}`}>
      {done && <Check size={13} />}
    </button>
  );
}
