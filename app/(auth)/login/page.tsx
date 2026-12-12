import { Wordmark } from "@/components/brand";
import { LoginForm } from "./form";
export default async function Login({ searchParams }: { searchParams: Promise<{ ready?: string; inactive?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="glow grid min-h-dvh place-items-center px-4">
      <div className="card w-full max-w-sm p-7">
        <Wordmark className="mb-8 h-6 w-auto text-mineral" />
        <h1 className="text-xl font-semibold">Standouta HQ</h1>
        <p className="muted mb-6 mt-1">{sp.ready ? "Password saved. Sign in to start." : sp.inactive ? "Your access is paused. Ask Amir." : "Sign in with your standouta.com email."}</p>
        <LoginForm />
      </div>
    </div>
  );
}
