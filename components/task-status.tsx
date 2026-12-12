"use client";
import { useTransition } from "react";
import { setTaskStatus } from "@/app/actions";
export function TaskStatus({ id, status }: { id: string; status: "todo" | "doing" | "done" }) {
  const [p, start] = useTransition();
  return (
    <button disabled={p} onClick={() => start(() => setTaskStatus(id, status === "todo" ? "doing" : "todo"))} className={`chip shrink-0 ${status === "doing" ? "bg-sky-500/15 text-sky-300" : "bg-raised text-zinc-500"}`}>
      {status === "doing" ? "In progress" : "Start"}
    </button>
  );
}
