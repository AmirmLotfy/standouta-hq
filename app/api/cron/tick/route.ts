import { NextResponse, type NextRequest } from "next/server";
import { tick, reminders, digest, docReminders, financeDaily } from "@/lib/tick";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const job = req.nextUrl.searchParams.get("job");
  if (job === "digest") return NextResponse.json({ digest: await digest(), docs: await docReminders(), finance: await financeDaily().catch((e) => String(e)) });
  const out = await tick();
  return NextResponse.json({ ...out, reminders: await reminders() });
}
