"use client";
import { useEffect, useState, useTransition } from "react";
import { Bell, BellOff, Download, Share, SquarePlus, Check, Smartphone } from "lucide-react";
import { savePushSubscription, removePushSubscription, sendTestPush, saveNotifyPrefs } from "@/app/actions";

/** Registers the service worker once per page load. */
export function PwaRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  return null;
}

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const standalone = () => typeof window !== "undefined" && (matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
const isIOS = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent) || (typeof navigator !== "undefined" && navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const deviceName = () => {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Computer";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${os} · ${br}${standalone() ? " · app" : ""}`;
};
function keyBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function InstallCard({ compact = false }: { compact?: boolean }) {
  const [evt, setEvt] = useState<BIP | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    setInstalled(standalone()); setIos(isIOS());
    const on = (e: Event) => { e.preventDefault(); setEvt(e as BIP); };
    const done = () => { setInstalled(true); setEvt(null); };
    window.addEventListener("beforeinstallprompt", on);
    window.addEventListener("appinstalled", done);
    return () => { window.removeEventListener("beforeinstallprompt", on); window.removeEventListener("appinstalled", done); };
  }, []);
  if (installed) return compact ? null : <p className="flex items-center gap-2 text-sm text-zinc-300"><Check size={16} className="text-citron" /> You're using the installed app on this device.</p>;
  if (evt) return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-zinc-300">Install Standouta HQ so it opens in its own window, like any app.</p>
      <button className="btn-primary" onClick={async () => { await evt.prompt(); const c = await evt.userChoice; if (c.outcome === "accepted") setInstalled(true); setEvt(null); }}><Download size={15} /> Install app</button>
    </div>
  );
  if (ios) return (
    <div className="text-sm text-zinc-300">
      <p className="mb-2">On iPhone and iPad, add it from Safari:</p>
      <ol className="space-y-1.5">
        <li className="flex items-center gap-2"><span className="dot text-citron" /> Tap <Share size={15} className="inline" /> <b className="font-medium text-mineral">Share</b> at the bottom of Safari.</li>
        <li className="flex items-center gap-2"><span className="dot text-citron" /> Tap <SquarePlus size={15} className="inline" /> <b className="font-medium text-mineral">Add to Home Screen</b>, then Add.</li>
        <li className="flex items-center gap-2"><span className="dot text-citron" /> Open Standouta from your Home Screen and turn on notifications below.</li>
      </ol>
    </div>
  );
  if (compact) return null;
  return <p className="flex items-center gap-2 text-sm text-zinc-400"><Smartphone size={15} className="shrink-0" /> Open this page in Chrome or Edge on your computer or Android phone to install it. On iPhone, use Safari.</p>;
}

type Prefs = Record<"replies" | "tasks" | "meetings" | "followups" | "wins" | "digest" | "clients" | "chat", boolean>;
const LABELS: [keyof Prefs, string, string][] = [
  ["replies", "Replies", "When a prospect of yours writes back"],
  ["meetings", "Meetings", "An hour before, and when someone books one"],
  ["tasks", "Tasks", "New tasks for you, and two hours before one is due"],
  ["followups", "Follow-ups", "When automatic follow-ups go out or fail"],
  ["wins", "Wins", "When anyone on the team closes a deal"],
  ["clients", "Clients", "When a client opens, accepts or signs a document, or sends a request"],
  ["chat", "Chat and tickets", "Direct messages, when someone mentions you, tickets given to you, and briefs"],
  ["digest", "Morning summary", "Your day, each morning"],
];

export function NotificationSettings({ vapidKey, prefs: initial, devices }: { vapidKey: string | null; prefs: Prefs; devices: number }) {
  const [state, setState] = useState<"checking" | "unsupported" | "needs-install" | "denied" | "off" | "on">("checking");
  const [prefs, setPrefs] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setState(isIOS() && !standalone() ? "needs-install" : "unsupported"); return;
      }
      if (Notification.permission === "denied") { setState("denied"); return; }
      const reg = await navigator.serviceWorker.ready;
      setState((await reg.pushManager.getSubscription()) ? "on" : "off");
    })();
  }, []);

  const turnOn = () => start(async () => {
    setMsg(null);
    if (!vapidKey) { setMsg("Notifications aren't set up on the server yet."); return; }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) });
    const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
    const r = await savePushSubscription(j, deviceName());
    if (!r.ok) { setMsg(r.error); await sub.unsubscribe(); return; }
    setState("on");
    const t = await sendTestPush();
    setMsg(t.ok ? "Done. A test notification is on its way." : t.error);
  });
  const turnOff = () => start(async () => {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
    setState("off"); setMsg(null);
  });
  const toggle = (k: keyof Prefs) => { const next = { ...prefs, [k]: !prefs[k] }; setPrefs(next); start(() => saveNotifyPrefs(next)); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          {state === "on" && <span className="flex items-center gap-2 text-zinc-200"><Bell size={16} className="text-citron" /> On for this device</span>}
          {state === "off" && <span className="flex items-center gap-2 text-zinc-300"><BellOff size={16} /> Off for this device</span>}
          {state === "denied" && <span className="text-coral">This browser has blocked notifications for Standouta. Allow them in the browser's site settings, then come back.</span>}
          {state === "needs-install" && <span className="text-zinc-300">On iPhone, add Standouta to your Home Screen first (steps above), then open it from there to turn notifications on.</span>}
          {state === "unsupported" && <span className="text-zinc-400">This browser can't show notifications.</span>}
          {state === "checking" && <span className="text-zinc-500">Checking this device…</span>}
          {devices > 0 && <span className="mt-1 block text-xs text-zinc-500">On {devices} device{devices > 1 ? "s" : ""} in total.</span>}
        </div>
        {state === "off" && <button className="btn-primary" disabled={pending} onClick={turnOn}><Bell size={15} /> Turn on notifications</button>}
        {state === "on" && <div className="flex gap-2"><button className="btn-ghost" disabled={pending} onClick={() => start(async () => { const t = await sendTestPush(); setMsg(t.ok ? "Test sent." : t.error); })}>Send a test</button><button className="btn-ghost" disabled={pending} onClick={turnOff}>Turn off</button></div>}
      </div>
      {msg && <p className="text-sm text-zinc-300">{msg}</p>}
      <div className="divide-y divide-line rounded-2xl border border-line">
        {LABELS.map(([k, label, sub]) => (
          <label key={k} className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3">
            <span><span className="block text-sm text-zinc-100">{label}</span><span className="block text-xs text-zinc-500">{sub}</span></span>
            <input type="checkbox" checked={prefs[k]} onChange={() => toggle(k)} className="h-4 w-4 accent-[#e5f06a]" />
          </label>
        ))}
      </div>
    </div>
  );
}

/** A one-line nudge on Home until this device has the app or notifications; can be dismissed. */
export function AppNudge() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    (async () => {
      if (localStorage.getItem("hq-nudge") === "no") return;
      let pushOn = false;
      try { pushOn = !!(await (await navigator.serviceWorker?.ready)?.pushManager?.getSubscription()); } catch {}
      setShow(!pushOn);
    })();
  }, []);
  if (!show) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-citron/40 px-4 py-3">
      <p className="flex items-center gap-2 text-sm text-zinc-200"><span className="dot text-citron" /> Get Standouta on your phone and turn on alerts for replies and meetings.</p>
      <div className="flex gap-2">
        <a href="/settings" className="btn-primary py-1.5">Set it up</a>
        <button className="btn-ghost py-1.5" onClick={() => { localStorage.setItem("hq-nudge", "no"); setShow(false); }}>Not now</button>
      </div>
    </div>
  );
}
