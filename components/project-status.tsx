"use client";
import { useTransition } from "react";
import { setProjectStatus } from "@/app/actions";
export function ProjectStatus({ id, status }: { id: string; status: string }) {
  const [p, start] = useTransition();
  return (
    <select disabled={p} defaultValue={status} onChange={(e) => start(() => setProjectStatus(id, e.target.value))} className="input w-auto py-1 text-xs">
      <option value="active">Active</option><option value="paused">Paused</option><option value="delivered">Delivered</option>
    </select>
  );
}
