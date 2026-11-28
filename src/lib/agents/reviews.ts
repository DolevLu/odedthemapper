import { prisma } from "@/lib/prisma";
import { AGENTS, COMPANY_START, type AgentKey } from "@/lib/agents/registry";
import { getFunnel, getGoalProgress, weekStart } from "@/lib/agents/metrics";

/** Weekly performance review per agent. Score 0..100 with the spec's weights:
 * 35 business contribution, 25 professional goals, 15 quality, 15 initiative, 10 collaboration.
 * A component that cannot be measured honestly is null and the remaining weights are re-normalised. Tasks that are
 * blocked by a missing integration or permission are excluded (the agent is not measured on what it cannot control).
 * With too little data the review says NoData instead of inventing a score. */

/** No score before the team has had a fair chance: the first WARMUP_DAYS days after COMPANY_START (or after the first
 * task of an agent) are reported as NoData, never as Critical. */
export const WARMUP_DAYS = 7;

const WEIGHTS = { business: 35, goals: 25, quality: 15, initiative: 15, collaboration: 10 } as const;

export type ReviewBreakdown = {
  components: Record<keyof typeof WEIGHTS, { value: number | null; note: string }>;
  raw: Record<string, number>;
};

function statusFor(score: number): string {
  return score >= 85 ? "Excellent" : score >= 65 ? "Good" : score >= 45 ? "Underperforming" : "Critical";
}

export async function reviewAgent(agentKey: AgentKey, from: Date, to: Date) {
  const [tasks, events, runs, outbox, experiments, memories] = await Promise.all([
    prisma.agentTask.findMany({ where: { agentKey, createdAt: { lt: to }, OR: [{ finishedAt: { gte: from } }, { finishedAt: null }, { createdAt: { gte: from } }] }, select: { status: true, createdBy: true, createdAt: true } }),
    prisma.agentEvent.findMany({ where: { agentKey, createdAt: { gte: from, lt: to } }, select: { kind: true } }),
    prisma.agentRun.findMany({ where: { agentKey, createdAt: { gte: from, lt: to } }, select: { ok: true, llmCalls: true } }),
    prisma.agentOutbox.count({ where: { agentKey, createdAt: { gte: from, lt: to } } }),
    prisma.agentExperiment.count({ where: { agentKey, startedAt: { gte: from, lt: to } } }),
    prisma.agentMemory.count({ where: { scope: agentKey, createdAt: { gte: from, lt: to } } }),
  ]);

  const mine = tasks.filter((t) => t.createdAt >= from || t.status !== "open");
  const actionable = mine.filter((t) => t.status !== "blocked" && t.status !== "cancelled");
  const done = actionable.filter((t) => t.status === "done").length;
  const failed = actionable.filter((t) => t.status === "failed").length;
  const blocked = mine.filter((t) => t.status === "blocked").length;
  const selfCreated = mine.filter((t) => t.createdBy === agentKey).length;
  const handoffs = events.filter((e) => e.kind === "handoff").length;
  const llmRuns = runs.filter((r) => r.llmCalls > 0);
  const llmOk = llmRuns.filter((r) => r.ok).length;

  const c: ReviewBreakdown["components"] = {
    business: { value: null, note: "" },
    goals: { value: null, note: "" },
    quality: { value: null, note: "" },
    initiative: { value: null, note: "" },
    collaboration: { value: null, note: "" },
  };

  c.goals = actionable.length ? { value: Math.round((done / actionable.length) * 100), note: `${done} of ${actionable.length} actionable tasks done (${blocked} blocked tasks excluded)` } : { value: null, note: "no actionable tasks this week" };
  const attempts = done + failed;
  c.quality = attempts || llmRuns.length ? { value: Math.round(100 - (failed / Math.max(1, attempts)) * 60 - (llmRuns.length ? (1 - llmOk / llmRuns.length) * 40 : 0)), note: `${failed} failed tasks, ${llmOk}/${llmRuns.length} model calls ok` } : { value: null, note: "nothing to assess yet" };
  const initiativeUnits = selfCreated + experiments * 2 + memories + outbox;
  c.initiative = { value: Math.min(100, initiativeUnits * 12), note: `${selfCreated} self-opened tasks, ${experiments} experiments, ${memories} memory entries, ${outbox} outbox drafts` };
  c.collaboration = handoffs ? { value: Math.min(100, 40 + handoffs * 15), note: `${handoffs} handoffs to other agents` } : { value: null, note: "no cross-agent work this week" };

  // Business contribution: only from real, attributable numbers.
  const funnel = await getFunnel(from, to);
  if (agentKey === "ceo") {
    const goals = await getGoalProgress(to);
    const g = goals.find((x) => x.state === "active") ?? goals[0];
    c.business = { value: Math.min(100, Math.round((g.sales / g.target) * 100)), note: `${g.sales}/${g.target} sales toward ${g.label}` };
  } else if (agentKey === "qa") {
    const rows = await prisma.bugReport.count({ where: { severity: "critical", status: { in: ["open", "fixing"] } } });
    c.business = { value: rows === 0 ? 100 : Math.max(0, 100 - rows * 40), note: `${rows} open critical bugs on the purchase path` };
  } else if (funnel.visitors === 0) {
    c.business = { value: null, note: "no visits recorded yet, contribution cannot be measured" };
  } else {
    const key = { social: "social", partnerships: "partner", community: "facebook", seo: "google", geo: "chatgpt" }[agentKey as string];
    const mine = key ? funnel.bySource.filter((s) => s.source.toLowerCase().includes(key)) : [];
    c.business = key ? { value: mine.length ? Math.min(100, mine.reduce((s, r) => s + r.purchases, 0) * 25 + mine.reduce((s, r) => s + r.visitors, 0)) : 0, note: mine.length ? `${mine.reduce((s, r) => s + r.visitors, 0)} visits, ${mine.reduce((s, r) => s + r.purchases, 0)} purchases attributed` : "no attributed visits yet" } : { value: null, note: "contribution measured at company level" };
  }

  let weighted = 0;
  let totalW = 0;
  (Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]).forEach((k) => {
    const v = c[k].value;
    if (v != null) {
      weighted += v * WEIGHTS[k];
      totalW += WEIGHTS[k];
    }
  });
  const firstTask = await prisma.agentTask.findFirst({ where: { agentKey }, orderBy: { createdAt: "asc" }, select: { createdAt: true } });
  const ageDays = (to.getTime() - Math.max(COMPANY_START.getTime(), firstTask?.createdAt.getTime() ?? to.getTime())) / 86400000;
  const warm = ageDays >= WARMUP_DAYS;
  const enoughData = warm && actionable.length >= 3 && totalW >= 40;
  const score = enoughData ? Math.round(weighted / totalW) : null;
  const status = score == null ? "NoData" : statusFor(score);
  const recs: string[] = [];
  if (!warm) recs.push(`Warm-up: scoring starts after ${WARMUP_DAYS} days of operation (${Math.max(0, Math.floor(ageDays))} so far)`);
  if (score != null) {
    if ((c.goals.value ?? 100) < 60) recs.push("Complete more of the planned tasks or split tasks that keep failing");
    if ((c.initiative.value ?? 100) < 40) recs.push("Open more self-directed work: experiments and insights");
    if ((c.business.value ?? 100) < 30) recs.push("Re-examine the channel strategy: low measurable contribution to sales");
  }
  return { score, status, breakdown: { components: c, raw: { done, failed, blocked, selfCreated, handoffs, outbox, experiments, memories } } as ReviewBreakdown, recommendations: recs };
}

/** Reviews every non-retired agent for the current week and stores one AgentReview per agent per week. */
export async function runWeeklyReviews() {
  const to = new Date();
  const from = new Date(to.getTime() - 7 * 86400000);
  const ws = weekStart(to);
  const defs = await prisma.agentDef.findMany({ where: { status: { not: "retired" } }, select: { key: true } });
  const keys = new Set(defs.map((d) => d.key));
  const out = [];
  for (const a of AGENTS) {
    if (!keys.has(a.key)) continue;
    const r = await reviewAgent(a.key, from, to);
    const row = await prisma.agentReview.upsert({
      where: { agentKey_weekStart: { agentKey: a.key, weekStart: ws } },
      create: { agentKey: a.key, weekStart: ws, score: r.score, status: r.status, breakdown: JSON.stringify(r.breakdown), recommendations: r.recommendations.join("\n") || null },
      update: { score: r.score, status: r.status, breakdown: JSON.stringify(r.breakdown), recommendations: r.recommendations.join("\n") || null },
    });
    out.push(row);
  }
  return out;
}
