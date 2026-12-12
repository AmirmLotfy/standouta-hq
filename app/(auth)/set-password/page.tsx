"use client";
import { Wordmark } from "@/components/brand";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";

function Form() {
  const r = useRouter();
  const sp = useSearchParams();
  const token = sp.get("token");
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<string | null>(sp.get("error") ? "This link has expired. Ask Amir for a new one, or use Forgot password." : null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return setMsg("Open this page from the link in your email.");
    if (pw.length < 10) return setMsg("Use at least 10 characters.");
    const { error } = await authClient.resetPassword({ newPassword: pw, token });
    if (error) return setMsg("This link has expired. Ask Amir for a new one.");
    r.replace("/login?ready=1");
  }
  return (
    <form onSubmit={save} className="card w-full max-w-sm space-y-3 p-7">
      <Wordmark className="mb-6 h-6 w-auto text-mineral" />
      <h1 className="text-xl font-semibold">Choose your password</h1>
      <p className="muted">You'll sign in with your standouta.com email and this password.</p>
      <input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (10+ characters)" />
      <button className="btn-primary w-full">Save password</button>
      {msg && <p className="text-xs text-amber-300">{msg}</p>}
    </form>
  );
}
export default function SetPassword() {
  return <div className="glow grid min-h-dvh place-items-center px-4"><Suspense><Form /></Suspense></div>;
}
