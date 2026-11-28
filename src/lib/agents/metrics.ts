import { prisma } from "@/lib/prisma";
import { COMPANY_START, SALES_GOALS } from "@/lib/agents/registry";

/** Real numbers only. Everything here is computed from the production database. Test and admin accounts are
 * excluded so the funnel reflects real customers. */

export type Funnel = {
  from: string;
  to: string;
  visitors: number;
  registrations: number;
  checkouts: number;
  purchases: number;
  revenueCents: number;
  conversion: { visitToRegister: number | null; registerToCheckout: number | null; checkoutToPurchase: number | null; visitToPurchase: number | null };
  bySource: { source: string; visitors: number; registrations: number; purchases: number; revenueCents: number }[];
  trackingStartedAt: string | null;
};

const ratio = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

export async function getFunnel(from: Date, to: Date = new Date()): Promise<Funnel> {
  const [visitorRows, regUsers, checkoutRows, paid, firstTrack] = await Promise.all([
    prisma.$queryRaw<{ source: string | null; n: bigint }[]>`
      SELECT "source", COUNT(DISTINCT "visitorId") AS n FROM "TrackEvent"
      WHERE "type" = 'view' AND "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY "source"`,
    prisma.user.findMany({ where: { createdAt: { gte: from, lt: to }, isAdmin: false }, select: { firstSource: true } }),
    prisma.subscription.findMany({
      where: { createdAt: { gte: from, lt: to }, planKey: "country", grantedByAdmin: false, user: { isAdmin: false } },
      select: { userId: true, attrSource: true },
    }),
    prisma.subscription.findMany({
      where: { status: "active", grantedByAdmin: false, planKey: { notIn: ["free", "trial"] }, user: { isAdmin: false }, OR: [{ paidAt: { gte: from, lt: to } }, { paidAt: null, createdAt: { gte: from, lt: to } }] },
      select: { amountCents: true, attrSource: true },
    }),
    prisma.trackEvent.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
  ]);

  const sources = new Map<string, { visitors: number; registrations: number; purchases: number; revenueCents: number }>();
  const row = (s: string | null | undefined) => {
    const k = s || "unknown";
    if (!sources.has(k)) sources.set(k, { visitors: 0, registrations: 0, purchases: 0, revenueCents: 0 });
    return sources.get(k)!;
  };
  let visitors = 0;
  for (const r of visitorRows) {
    const n = Number(r.n);
    visitors += n;
    row(r.source).visitors += n;
  }
  for (const u of regUsers) row(u.firstSource).registrations += 1;
  let revenueCents = 0;
  for (const p of paid) {
    revenueCents += p.amountCents;
    const r = row(p.attrSource);
    r.purchases += 1;
    r.revenueCents += p.amountCents;
  }
  const checkoutUsers = new Set(checkoutRows.map((c) => c.userId)).size;

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    visitors,
    registrations: regUsers.length,
    checkouts: checkoutUsers,
    purchases: paid.length,
    revenueCents,
    conversion: {
      visitToRegister: ratio(regUsers.length, visitors),
      registerToCheckout: ratio(checkoutUsers, regUsers.length),
      checkoutToPurchase: ratio(paid.length, checkoutUsers),
      visitToPurchase: ratio(paid.length, visitors),
    },
    bySource: [...sources.entries()].map(([source, v]) => ({ source, ...v })).sort((a, b) => b.purchases - a.purchases || b.visitors - a.visitors),
    trackingStartedAt: firstTrack?.createdAt.toISOString() ?? null,
  };
}

export type GoalProgress = { key: string; label: string; target: number; sales: number; daysLeft: number; neededPerWeek: number | null; onTrack: boolean; state: "upcoming" | "active" | "ended" };

/** Sales since COMPANY_START against each goal window. The spec's week-1 target (10) is faster than the month-1 pace
 * (30 per ~4.3 weeks, about 7 per week), so after week 1 the required pace is recomputed from the remaining gap. */
export async function getGoalProgress(now = new Date()): Promise<GoalProgress[]> {
  const out: GoalProgress[] = [];
  for (const g of SALES_GOALS) {
    const from = new Date(COMPANY_START.getTime() + g.startDay * 86400000);
    const end = new Date(COMPANY_START.getTime() + g.endDay * 86400000);
    const state = now < from ? "upcoming" : now >= end ? "ended" : "active";
    const f = state === "upcoming" ? null : await getFunnel(from, state === "ended" ? end : now);
    const sales = f?.purchases ?? 0;
    const daysLeft = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 86400000));
    const gap = Math.max(0, g.target - sales);
    const neededPerWeek = state === "active" && daysLeft > 0 ? Math.round((gap / (daysLeft / 7)) * 10) / 10 : null;
    const frac = state === "active" ? (now.getTime() - from.getTime()) / (end.getTime() - from.getTime()) : state === "ended" ? 1 : 0;
    out.push({ key: g.key, label: g.label, target: g.target, sales, daysLeft, neededPerWeek, onTrack: state === "upcoming" ? true : sales >= Math.floor(g.target * frac), state });
  }
  return out;
}

export function weekStart(d = new Date()): Date {
  const j = new Date(d.toLocaleString("en-US", { timeZone: "Asia/Jerusalem" }));
  j.setHours(0, 0, 0, 0);
  j.setDate(j.getDate() - j.getDay()); // Sunday
  const off = d.getTime() - new Date(d.toLocaleString("en-US", { timeZone: "Asia/Jerusalem" })).getTime();
  return new Date(j.getTime() + off);
}
