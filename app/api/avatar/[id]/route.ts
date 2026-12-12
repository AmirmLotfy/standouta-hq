import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { one } from "@/lib/db";

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
const esc = (s: string) => s.replace(/[<>&"]/g, "");

/** A team member's photo, or their initials on their colour when they haven't added one. Staff only. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response("Not signed in", { status: 401 });
  const { id } = await params;
  const m = await one<{ avatar: string | null; full_name: string; color: string }>("select avatar, full_name, color from members where user_id = $1", [id]);
  const cache = { "Cache-Control": "private, max-age=600" };
  const hit = m?.avatar?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (hit) return new Response(Buffer.from(hit[2], "base64"), { headers: { "Content-Type": hit[1], ...cache } });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${esc(m?.color ?? "#e5f06a")}"/><text x="32" y="33" dominant-baseline="middle" text-anchor="middle" font-family="system-ui,sans-serif" font-size="24" font-weight="600" fill="#20211f">${esc(initials(m?.full_name ?? "?"))}</text></svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml", ...cache } });
}
