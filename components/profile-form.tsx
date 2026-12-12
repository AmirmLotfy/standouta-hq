"use client";
import { useRef, useState, useTransition } from "react";
import { Camera, Loader2, Check, Trash2 } from "lucide-react";
import { saveProfile } from "@/app/team-actions";

/** Crops the picked photo to a centred square and shrinks it to 256px in the browser, so only a small JPEG is uploaded. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("That file isn't a photo we can read.")); i.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
    return c.toDataURL("image/jpeg", 0.85);
  } finally { URL.revokeObjectURL(url); }
}

export function ProfileForm({ me, onSaved, submitLabel = "Save profile" }: { me: { user_id: string; full_name: string; color: string; title: string | null; phone: string | null; bio: string | null; avatar_v: string | null }; onSaved?: () => void; submitLabel?: string }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [title, setTitle] = useState(me.title ?? "");
  const [phone, setPhone] = useState(me.phone ?? "");
  const [bio, setBio] = useState(me.bio ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const current = photo ?? (!removed && me.avatar_v ? `/api/avatar/${encodeURIComponent(me.user_id)}?v=${me.avatar_v}` : null);
  const initials = me.full_name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <button type="button" onClick={() => input.current?.click()} className="group relative h-24 w-24 shrink-0 overflow-hidden rounded-full" style={{ background: me.color }} aria-label="Choose a photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {current ? <img src={current} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full w-full place-items-center text-2xl font-semibold text-[#20211f]">{initials}</span>}
          <span className="absolute inset-0 grid place-items-center bg-black/50 opacity-0 transition group-hover:opacity-100"><Camera size={22} /></span>
        </button>
        <div className="space-y-1.5">
          <button type="button" onClick={() => input.current?.click()} className="btn-soft text-sm"><Camera size={15} /> {current ? "Change photo" : "Add a photo"}</button>
          {current && <button type="button" onClick={() => { setPhoto(null); setRemoved(true); }} className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-coral"><Trash2 size={12} /> Remove</button>}
          <p className="text-[11px] text-zinc-500">A clear face photo helps the team and shows on chat, tasks and the leaderboard.</p>
        </div>
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setPhoto(await shrink(f)); setRemoved(false); setMsg(null); } catch (err) { setMsg(err instanceof Error ? err.message : "Couldn't read that photo"); } e.target.value = ""; }} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="label mb-1 block">Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Account Manager" className="input" /></label>
        <label className="block"><span className="label mb-1 block">Phone (for the team)</span><input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+20 ..." className="input" inputMode="tel" /></label>
      </div>
      <label className="block"><span className="label mb-1 block">A line about you</span><textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={2} placeholder="What you love working on" className="input text-sm" dir="auto" /></label>
      {msg && <p className="text-sm text-coral">{msg}</p>}
      <button type="button" disabled={busy} onClick={() => start(async () => {
        try { await saveProfile({ avatar: photo, title, phone, bio, removePhoto: removed }); setSaved(true); setTimeout(() => setSaved(false), 2000); onSaved?.(); }
        catch (e) { setMsg(e instanceof Error ? e.message : "Couldn't save"); }
      })} className="btn-primary">{busy ? <Loader2 size={15} className="animate-spin" /> : saved ? <Check size={15} /> : null} {saved ? "Saved" : submitLabel}</button>
    </div>
  );
}
