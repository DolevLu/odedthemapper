import { NextResponse } from "next/server";
import { tick } from "@/lib/agents/runtime";

// A tick may run several handlers (HTTP checks, DB reads, a few model calls).
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** The scheduler entry point. Called every 15 minutes by a free Cloudflare Worker cron (and once a day by the Vercel
 * cron in vercel.json as a fallback). Same bearer secret as the existing cron route (CRON_SECRET). */
async function handle(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  // Stop starting new tasks after 25s: a single task (HTTP plus one model call) can take up to ~25s, and the function limit is 60s.
  const summary = await tick(25000);
  return NextResponse.json({ ok: true, ...summary });
}

export const GET = handle;
export const POST = handle;
