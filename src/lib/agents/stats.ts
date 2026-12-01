import { prisma } from "@/lib/prisma";
import { AGENTS } from "@/lib/agents/registry";

/** Everything the Command Center shows is computed here from real rows. */

export type DayPoint = { day: string; visitors: number; registrations: number; checkouts: number; purchases: number };

function jerusalemDay(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(d);
}

export async function getDailySeries(days = 14): Promise<DayPoint[]> {
  const since = new Date(Date.now() - days * 86400000);
  const [events, subs] = await Promise.all([
    prisma.trackEvent.findMany({ where: { createdAt: { gte: since } }, select: { type: true, visitorId: true, createdAt: true } }),
    prisma.subscription.findMany({ where: { status: "active", grantedByAdmin: false, planKey: { notIn: ["free", "trial"] }, user: { isAdmin: false }, OR: [{ paidAt: { gte: since } }, { paidAt: null, createdAt: { gte: since } }] }, select: { paidAt: true, createdAt: true } }),
  ]);
  const map = new Map<string, { v: Set<string>; r: number; c: number; p: number }>();
  for (let i = days - 1; i >= 0; i--) map.set(jerusalemDay(new Date(Date.now() - i * 86400000)), { v: new Set(), r: 0, c: 0, p: 0 });
  for (const e of events) {
    const d = map.get(jerusalemDay(e.createdAt));
    if (!d) continue;
    if (e.type === "view") d.v.add(e.visitorId);
    else if (e.type === "register") d.r++;
    else if (e.type === "checkout") d.c++;
  }
  for (const s of subs) {
    const d = map.get(jerusalemDay(s.paidAt ?? s.createdAt));
    if (d) d.p++;
  }
  return [...map.entries()].map(([day, v]) => ({ day: day.slice(5), visitors: v.v.size, registrations: v.r, checkouts: v.c, purchases: v.p }));
}

export type AgentStat = {
  key: string;
  done: number;
  failed: number;
  open: number;
  blocked: number;
  outputs: number;
  published: number;
  llmCalls: number;
  tokens: number;
  events: number;
  memories: number;
  experiments: number;
  lastActive: Date | null;
  perDay: { day: string; n: number }[];
};

export async function getAgentStats(): Promise<Record<string, AgentStat>> {
  const week = new Date(Date.now() - 7 * 86400000);
  const [tasks, outbox, published, runs, events, mems, exps, lastEv, doneRecent] = await Promise.all([
    prisma.agentTask.groupBy({ by: ["agentKey", "status"], _count: { _all: true } }),
    prisma.agentOutbox.groupBy({ by: ["agentKey"], _count: { _all: true } }),
    prisma.agentOutbox.groupBy({ by: ["agentKey"], where: { status: "published" }, _count: { _all: true } }),
    prisma.agentRun.groupBy({ by: ["agentKey"], _sum: { llmCalls: true, tokensIn: true, tokensOut: true } }),
    prisma.agentEvent.groupBy({ by: ["agentKey"], _count: { _all: true } }),
    prisma.agentMemory.groupBy({ by: ["scope"], _count: { _all: true } }),
    prisma.agentExperiment.groupBy({ by: ["agentKey"], _count: { _all: true } }),
    prisma.agentEvent.groupBy({ by: ["agentKey"], _max: { createdAt: true } }),
    prisma.agentTask.findMany({ where: { status: "done", finishedAt: { gte: week } }, select: { agentKey: true, finishedAt: true } }),
  ]);
  const out: Record<string, AgentStat> = {};
  for (const a of AGENTS) {
    const t = (s: string) => tasks.find((x) => x.agentKey === a.key && x.status === s)?._count._all ?? 0;
    const r = runs.find((x) => x.agentKey === a.key);
    const days = new Map<string, number>();
    for (let i = 6; i >= 0; i--) days.set(jerusalemDay(new Date(Date.now() - i * 86400000)).slice(5), 0);
    for (const d of doneRecent.filter((x) => x.agentKey === a.key)) {
      const k = jerusalemDay(d.finishedAt!).slice(5);
      if (days.has(k)) days.set(k, (days.get(k) ?? 0) + 1);
    }
    out[a.key] = {
      key: a.key,
      done: t("done"),
      failed: t("failed"),
      open: t("open") + t("in_progress"),
      blocked: t("blocked"),
      outputs: outbox.find((x) => x.agentKey === a.key)?._count._all ?? 0,
      published: published.find((x) => x.agentKey === a.key)?._count._all ?? 0,
      llmCalls: r?._sum.llmCalls ?? 0,
      tokens: (r?._sum.tokensIn ?? 0) + (r?._sum.tokensOut ?? 0),
      events: events.find((x) => x.agentKey === a.key)?._count._all ?? 0,
      memories: mems.find((x) => x.scope === a.key)?._count._all ?? 0,
      experiments: exps.find((x) => x.agentKey === a.key)?._count._all ?? 0,
      lastActive: lastEv.find((x) => x.agentKey === a.key)?._max.createdAt ?? null,
      perDay: [...days.entries()].map(([day, n]) => ({ day, n })),
    };
  }
  return out;
}

export async function getTotals() {
  const [tasksDone, tasksFailed, events, runs, outbox, published, leads, deals, exps, mems, intel, bugsOpen, bugsFixed] = await Promise.all([
    prisma.agentTask.count({ where: { status: "done" } }),
    prisma.agentTask.count({ where: { status: "failed" } }),
    prisma.agentEvent.count(),
    prisma.agentRun.aggregate({ _sum: { llmCalls: true, tokensIn: true, tokensOut: true }, _count: { _all: true } }),
    prisma.agentOutbox.count(),
    prisma.agentOutbox.count({ where: { status: "published" } }),
    prisma.partnerLead.count(),
    prisma.partnerLead.count({ where: { status: { in: ["closed", "published", "measured"] } } }),
    prisma.agentExperiment.count(),
    prisma.agentMemory.count(),
    prisma.intelItem.count(),
    prisma.bugReport.count({ where: { status: { in: ["open", "fixing"] } } }),
    prisma.bugReport.count({ where: { status: { in: ["fixed", "verified"] } } }),
  ]);
  return { tasksDone, tasksFailed, events, runs: runs._count._all, llmCalls: runs._sum.llmCalls ?? 0, tokens: (runs._sum.tokensIn ?? 0) + (runs._sum.tokensOut ?? 0), outbox, published, leads, deals, exps, mems, intel, bugsOpen, bugsFixed };
}

/** Facebook is the main organic channel: what went out, what waits, which real groups are registered. */
export async function getFacebookPanel() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const week = new Date(Date.now() - 7 * 86400000);
  const [published, queue, regRows, todayCount] = await Promise.all([
    prisma.agentOutbox.findMany({ where: { channel: "facebook_group", status: { in: ["published", "approved"] } }, orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.agentOutbox.count({ where: { channel: "facebook_group", status: "draft" } }),
    prisma.intelItem.findMany({ where: { kind: "fb_group" }, orderBy: { createdAt: "desc" }, take: 300, select: { subject: true, data: true } }),
    prisma.agentOutbox.count({ where: { channel: "facebook_group", status: { in: ["published", "approved"] }, createdAt: { gte: start } } }),
  ]);
  const seen = new Set<string>();
  const groups = regRows.filter((r) => !seen.has(r.subject) && seen.add(r.subject)).map((r) => ({ name: r.subject, ...(JSON.parse(r.data ?? "{}") as { url?: string; members?: number; promoAllowed?: boolean }) }));
  const posts = published.map((o) => {
    let c: { group?: string; members?: number } = {};
    try { c = JSON.parse(o.content); } catch {}
    return { id: o.id, status: o.status, title: o.title ?? "", url: o.externalUrl, group: c.group ?? "", members: c.members ?? 0, at: o.publishedAt ?? o.createdAt };
  });
  return {
    today: todayCount,
    week: published.filter((o) => (o.publishedAt ?? o.createdAt) >= week).length,
    queue,
    groupsRegistered: groups.length,
    reach: posts.filter((p) => p.status === "published" && p.at >= week).reduce((s, p) => s + p.members, 0),
    posts: posts.slice(0, 6),
  };
}
