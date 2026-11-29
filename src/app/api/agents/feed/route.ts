import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTotals } from "@/lib/agents/stats";

export const dynamic = "force-dynamic";

/** Live data for the Command Center (polled by the page). Owner only. */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const u = await prisma.user.findUnique({ where: { id: session.user.id }, select: { isAdmin: true } });
  if (!u?.isAdmin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const [events, totals, running, lastRun] = await Promise.all([
    prisma.agentEvent.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    getTotals(),
    prisma.agentTask.findMany({ where: { status: "in_progress" }, select: { agentKey: true, title: true } }),
    prisma.agentRun.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);
  return NextResponse.json({ events, totals, running, lastRun: lastRun?.createdAt ?? null, now: new Date().toISOString() });
}
