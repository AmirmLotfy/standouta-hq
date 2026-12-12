import { headers, cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/me";
import { auth } from "@/lib/auth";
import { Nav, MobileMore, NavToggle } from "@/components/nav";
import { PwaRegister } from "@/components/pwa";

async function signOut() {
  "use server";
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  const nav = (await cookies()).get("hq-nav")?.value === "hidden" ? "hidden" : "shown";
  return (
    <div id="hq-app" data-nav={nav} className="min-h-dvh">
      <NavToggle />
      <PwaRegister />
      <Nav name={me.full_name} role={me.role} signOutAction={signOut} />
      <main className="hq-main mx-auto max-w-6xl px-4 pb-28 pt-6 md:ml-60 md:px-8 md:pb-12 md:pt-10">
        <MobileMore role={me.role} />
        {children}
      </main>
    </div>
  );
}
