import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { one } from "@/lib/db";
import type { Role } from "@/lib/types";

export type Me = { user_id: string; full_name: string; email: string; role: Role; title: string | null; send_as: string | null; signature: string | null; color: string; monthly_contact_target: number };

export async function getMe(): Promise<Me> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const me = await one<Me>("select * from members where user_id = $1 and is_active", [session.user.id]);
  if (!me) redirect("/login?inactive=1");
  return me;
}
export const isLead = (r: Role) => r === "owner" || r === "manager";
