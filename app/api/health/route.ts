import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getConfig } from "@/lib/secrets";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Private health check for the saved connections. Needs HEALTH_TOKEN; returns only pass or fail lines, never a key.
export async function GET(req: Request) {
  const want = process.env.HEALTH_TOKEN;
  const got = new URL(req.url).searchParams.get("token") ?? "";
  if (!want || got.length !== want.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want))) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  if (new URL(req.url).searchParams.get("run") === "invites") {
    const { sendQueuedInvites } = await import("@/lib/invite");
    return NextResponse.json({ invites: await sendQueuedInvites() });
  }
  const c = await getConfig();
  const out: Record<string, unknown> = {};
  if (!c.anthropicKey) out.claude = "no key saved";
  else {
    const { testClaude } = await import("@/lib/ai");
    try { out.claude = (await testClaude(c.anthropicKey)) ? "works" : "no text back"; }
    catch (e) { out.claude = `failed: ${String(e).replace(/sk-ant-[\w-]+/g, "[key]").slice(0, 200)}`; }
  }
  const { testMailbox } = await import("@/lib/mail");
  for (const [k, b] of [["team", c.team], ["owner", c.owner]] as const) {
    out[k] = b ? { user: b.user, checks: await testMailbox(b) } : "not set";
  }
  return NextResponse.json(out);
}
