import { redirect } from "next/navigation";
import { Wordmark, Mark } from "@/components/brand";
import { PortalLogin } from "@/components/portal-forms";
import { portalUser } from "@/lib/portal";

export const dynamic = "force-dynamic";

export default async function Login() {
  if (await portalUser()) redirect("/portal");
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3"><Mark className="h-10 w-10" /><Wordmark className="h-6 w-auto" /></div>
        <div className="rounded-[24px] bg-white p-7 shadow-[0_20px_60px_-30px_#0006]">
          <h1 className="text-xl font-semibold">Client portal</h1>
          <p className="mb-6 mt-1 text-sm text-[#6d6e67]">Follow your projects, documents and requests. بوابة العملاء</p>
          <PortalLogin />
        </div>
        <p className="mt-6 text-center text-xs text-[#8a8b83]">No access yet? Ask your account manager at Standouta to invite you.</p>
      </div>
    </div>
  );
}
