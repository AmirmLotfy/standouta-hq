import { Wordmark } from "@/components/brand";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { one, q } from "@/lib/db";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

// One-time setup: creates the owner account for OWNER_EMAIL. Needs the private SETUP_TOKEN in the link,
// so nobody else can claim the owner account first. Closes itself once any member exists.
const tokenOk = (t: unknown) => !!process.env.SETUP_TOKEN && typeof t === "string" && t === process.env.SETUP_TOKEN;

async function createOwner(f: FormData) {
  "use server";
  if (!tokenOk(f.get("token"))) redirect("/login");
  const has = await one("select 1 from members limit 1");
  if (has) redirect("/login");
  const email = (process.env.OWNER_EMAIL ?? "").toLowerCase();
  const name = String(f.get("name") ?? "").trim() || "Owner";
  const password = String(f.get("password") ?? "");
  if (!email || password.length < 10) redirect(`/setup?e=1&token=${encodeURIComponent(String(f.get("token")))}`);
  const res = await auth.api.createUser({ body: { email, name, password } });
  await q("insert into members (user_id, full_name, email, role, title, send_as, color, monthly_contact_target) values ($1,$2,$3,'owner','Founder',$3,'#e5f06a',0)", [res.user.id, name, email]);
  await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
  redirect("/");
}

export default async function Setup({ searchParams }: { searchParams: Promise<{ e?: string; token?: string }> }) {
  const has = await one("select 1 from members limit 1");
  if (has) redirect("/login");
  const sp = await searchParams;
  if (!tokenOk(sp.token)) redirect("/login");
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <form action={createOwner} className="card w-full max-w-sm space-y-3 p-7">
        <Wordmark className="mb-6 h-6 w-auto text-mineral" />
        <h1 className="text-xl font-semibold">Set up Standouta HQ</h1>
        <p className="muted">This creates the owner account for {process.env.OWNER_EMAIL}. It only works once.</p>
        <input type="hidden" name="token" value={sp.token} />
        <input name="name" placeholder="Your name" className="input" required />
        <input name="password" type="password" autoComplete="new-password" placeholder="Password (10+ characters)" className="input" required />
        <button className="btn-primary w-full">Create my account</button>
        {sp.e && <p className="text-xs text-amber-300">Use at least 10 characters.</p>}
      </form>
    </div>
  );
}
