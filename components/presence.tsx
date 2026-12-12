"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const ping = (body: object) => fetch("/api/ping", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => {});

/** Counts minutes only while this tab is visible and someone touched it in the last 3 minutes. */
export function Presence() {
  const path = usePathname();
  const lastInput = useRef(Date.now());
  useEffect(() => { ping({ page: 1 }); }, [path]);
  useEffect(() => {
    const mark = () => { lastInput.current = Date.now(); };
    const evs = ["pointerdown", "keydown", "scroll", "pointermove", "touchstart"] as const;
    evs.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const t = setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - lastInput.current < 180_000) ping({ beat: 1 });
    }, 60_000);
    return () => { clearInterval(t); evs.forEach((e) => window.removeEventListener(e, mark)); };
  }, []);
  return null;
}
