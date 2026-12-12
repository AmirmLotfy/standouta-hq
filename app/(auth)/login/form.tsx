"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function LoginForm() {
  const r = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signIn(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const { error } = await authClient.signIn.email({ email, password });
    setBusy(false);
    if (error) return setMsg("That email and password don't match.");
    r.replace("/"); r.refresh();
  }
  async function reset() {
    if (!email) return setMsg("Type your email first.");
    setBusy(true);
    await authClient.requestPasswordReset({ email, redirectTo: "/set-password" });
    setBusy(false);
    setMsg("If that email is on the team, a link to set your password is on its way.");
  }
  return (
    <form onSubmit={signIn} className="space-y-3">
      <input className="input" type="email" autoComplete="email" placeholder="you@standouta.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input className="input" type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <button className="btn-primary w-full" disabled={busy}>Sign in</button>
      <button type="button" onClick={reset} className="w-full text-center text-xs text-zinc-400 hover:text-zinc-200">Forgot your password?</button>
      {msg && <p className="text-center text-xs text-amber-300">{msg}</p>}
    </form>
  );
}
