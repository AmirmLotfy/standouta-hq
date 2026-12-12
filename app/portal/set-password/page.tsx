import { Wordmark, Mark } from "@/components/brand";
import { PortalSetPassword } from "@/components/portal-forms";
import { readLinkToken } from "@/lib/portal";
import { one } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function SetPassword({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const token = (await searchParams).token ?? "";
  const t = token ? await readLinkToken(token) : null;
  const lang = t ? (await one<{ language: string }>("select c.language from portal_users u join clients c on c.id = u.client_id where u.id = $1", [t.portal_user_id]))?.language : "en";
  const ar = lang === "ar";
  return (
    <div dir={ar ? "rtl" : "ltr"} className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3"><Mark className="h-10 w-10" /><Wordmark className="h-6 w-auto" /></div>
        <div className="rounded-[24px] bg-white p-7 shadow-[0_20px_60px_-30px_#0006]">
          {t ? (
            <>
              <h1 className="text-xl font-semibold">{ar ? `أهلًا ${t.name.split(" ")[0]}` : `Welcome, ${t.name.split(" ")[0]}`}</h1>
              <p className="mb-6 mt-1 text-sm text-[#6d6e67]">{ar ? `اختر كلمة مرور لحسابك ${t.email}` : `Choose a password for ${t.email}.`}</p>
              <PortalSetPassword token={token} ar={ar} />
            </>
          ) : (
            <>
              <h1 className="text-xl font-semibold">This link has expired</h1>
              <p className="mt-2 text-sm text-[#6d6e67]">Links work once, for a limited time. Use “Forgot your password” on the <a href="/portal/login" className="underline">sign-in page</a>, or ask your account manager for a new invite.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
