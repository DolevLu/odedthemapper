import { prisma } from "@/lib/prisma";
import { createTask, jerusalemHour, jerusalemWeekday, logEvent, onceKey } from "@/lib/agents/core";
import { HANDLERS } from "@/lib/agents/handlers";
import { HANDLERS_EXTRA } from "@/lib/agents/handlers2";
import { AGENTS } from "@/lib/agents/registry";
import { prisma as db } from "@/lib/prisma";
import { syncAgentDefs, type AgentKey } from "@/lib/agents/registry";
import { weekStart } from "@/lib/agents/metrics";

/** What each agent does on a schedule. Every entry becomes an idempotent task (dedupeKey) so a tick that runs twice,
 * or two ticks that overlap, never duplicates work. Day 0 = Sunday (Asia/Jerusalem). */
type Sched = { agent: AgentKey; kind: string; title: string; input?: Record<string, unknown>; keySuffix?: string; every: "hour" | "day" | "week" | "weekday"; days?: number[]; afterHour?: number; scores: { sales: number; revenue: number; urgency: number; effort: number } };

const SCHEDULE: Sched[] = [
  { agent: "qa", kind: "qa.synthetic_checks", title: "Hourly check of the purchase path", every: "hour", scores: { sales: 9, revenue: 8, urgency: 8, effort: 2 } },
  { agent: "ceo", kind: "ceo.daily_review", title: "Daily business review", every: "day", afterHour: 6, scores: { sales: 10, revenue: 9, urgency: 9, effort: 3 } },
  { agent: "growth", kind: "growth.funnel_report", title: "Daily funnel and goals report", every: "day", afterHour: 6, scores: { sales: 8, revenue: 8, urgency: 8, effort: 2 } },
  { agent: "growth", kind: "growth.leak_analysis", title: "Find the biggest funnel leak", every: "day", afterHour: 7, scores: { sales: 9, revenue: 8, urgency: 7, effort: 3 } },
  { agent: "social", kind: "social.content_batch", title: "Prepare today's content", every: "day", afterHour: 7, scores: { sales: 8, revenue: 7, urgency: 7, effort: 5 } },
  { agent: "developer", kind: "developer.triage", title: "Triage bugs and proposals", every: "day", afterHour: 8, scores: { sales: 6, revenue: 5, urgency: 6, effort: 3 } },
  { agent: "community", kind: "community.community_plan", title: "Prepare community posts and answers", every: "weekday", days: [0, 2, 4], afterHour: 8, scores: { sales: 6, revenue: 5, urgency: 5, effort: 4 } },
  { agent: "partnerships", kind: "partnerships.partner_plan", title: "Partner outreach plan", every: "weekday", days: [1], afterHour: 8, scores: { sales: 7, revenue: 6, urgency: 5, effort: 5 } },
  { agent: "seo", kind: "seo.seo_audit", title: "Technical SEO audit", every: "weekday", days: [2], afterHour: 8, scores: { sales: 6, revenue: 6, urgency: 5, effort: 3 } },
  { agent: "seo", kind: "seo.keyword_plan", title: "Keyword and article plan", every: "weekday", days: [3], afterHour: 8, scores: { sales: 5, revenue: 5, urgency: 4, effort: 5 } },
  { agent: "geo", kind: "geo.readiness", title: "AI search readiness check", every: "weekday", days: [4], afterHour: 8, scores: { sales: 5, revenue: 4, urgency: 4, effort: 3 } },
  { agent: "geo", kind: "geo.probe", title: "Probe AI assistants for Travi mentions", every: "weekday", days: [5], afterHour: 8, scores: { sales: 4, revenue: 3, urgency: 3, effort: 3 } },
  { agent: "uiux", kind: "uiux.conversion_review", title: "Conversion review and experiments", every: "weekday", days: [0], afterHour: 9, scores: { sales: 8, revenue: 7, urgency: 6, effort: 5 } },
  { agent: "ceo", kind: "ceo.weekly_report", title: "Weekly management report", every: "weekday", days: [6], afterHour: 18, scores: { sales: 8, revenue: 6, urgency: 8, effort: 5 } },
  { agent: "ceo", kind: "ceo.pricing_review", title: "Review pricing, packages and landing copy (free hand)", every: "weekday", days: [0], afterHour: 10, scores: { sales: 9, revenue: 9, urgency: 6, effort: 4 } },
  { agent: "developer", kind: "system.prune", title: "Maintenance: prune old raw logs", every: "weekday", days: [5], afterHour: 3, scores: { sales: 1, revenue: 1, urgency: 2, effort: 1 } },
  { agent: "growth", kind: "growth.competitor_scan", title: "Scan competitors' public pages", every: "weekday", days: [1, 4], afterHour: 9, scores: { sales: 7, revenue: 6, urgency: 5, effort: 4 } },
  { agent: "seo", kind: "seo.trend_watch", title: "Market watch: destination interest and search suggestions", every: "day", afterHour: 8, scores: { sales: 6, revenue: 5, urgency: 5, effort: 3 } },
  { agent: "growth", kind: "growth.experiment_review", title: "Review running experiments", every: "weekday", days: [0], afterHour: 10, scores: { sales: 5, revenue: 4, urgency: 4, effort: 3 } },
  { agent: "partnerships", kind: "partnerships.outreach_queue", title: "Prepare personal outreach for real leads", every: "day", afterHour: 9, scores: { sales: 7, revenue: 6, urgency: 5, effort: 4 } },
  ...AGENTS.map((a): Sched => ({ agent: a.key, kind: "agent.retrospective", title: `Weekly retrospective: ${a.name}`, input: { agent: a.key }, keySuffix: a.key, every: "weekday", days: [6], afterHour: 19, scores: { sales: 5, revenue: 4, urgency: 4, effort: 3 } })),
];

export async function ensureScheduledTasks(now = new Date()): Promise<number> {
  const hour = jerusalemHour(now);
  const wd = jerusalemWeekday(now);
  let created = 0;
  for (const s of SCHEDULE) {
    if (s.afterHour != null && hour < s.afterHour) continue;
    if (s.every === "weekday" && !s.days?.includes(wd)) continue;
    const base = s.every === "week" ? `once:${s.kind}:${weekStart(now).toISOString().slice(0, 10)}` : onceKey(s.kind, now);
    const dedupeKey = s.keySuffix ? `${base}:${s.keySuffix}` : base;
    const r = await createTask({ agentKey: s.agent, kind: s.kind, title: s.title, input: s.input, dedupeKey, createdBy: "system", scores: s.scores });
    if (r.created) created++;
  }
  // Bootstrap: the very first competitor scan should not wait for Monday.
  if ((await db.intelItem.count({ where: { kind: "competitor" } })) === 0) {
    const r = await createTask({ agentKey: "growth", kind: "growth.competitor_scan", title: "First scan of competitors' public pages", dedupeKey: "bootstrap:competitor_scan", createdBy: "system", scores: { sales: 7, revenue: 6, urgency: 6, effort: 4 } });
    if (r.created) created++;
  }
  return created;
}

const LOCK_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 3;

/** A crashed or timed-out run leaves a task in_progress with an expired lock: put it back in the queue, or fail it
 * for good after MAX_ATTEMPTS. */
async function recoverStale(now: Date) {
  const stale = await prisma.agentTask.findMany({ where: { status: "in_progress", lockedUntil: { lt: now } }, select: { id: true, attempts: true, agentKey: true, title: true } });
  for (const t of stale) {
    if (t.attempts >= MAX_ATTEMPTS) {
      await prisma.agentTask.update({ where: { id: t.id }, data: { status: "failed", failureReason: "Run crashed or timed out repeatedly", finishedAt: now, lockedUntil: null } });
      await logEvent(t.agentKey as AgentKey, "error", `Task failed after ${t.attempts} attempts: ${t.title}`, "crash or timeout", { taskId: t.id });
    } else {
      await prisma.agentTask.update({ where: { id: t.id }, data: { status: "open", lockedUntil: null, lockedBy: null } });
    }
  }
}

async function claimNext(runId: string, now: Date) {
  const paused = await prisma.agentDef.findMany({ where: { status: { not: "active" } }, select: { key: true } });
  const candidates = await prisma.agentTask.findMany({
    where: { status: "open", agentKey: { notIn: paused.map((p) => p.key) }, OR: [{ dueAt: null }, { dueAt: { lte: now } }], AND: [{ OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] }] },
    orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
    take: 10,
  });
  for (const c of candidates) {
    if (c.dependsOnId) {
      const dep = await prisma.agentTask.findUnique({ where: { id: c.dependsOnId }, select: { status: true } });
      if (dep && dep.status !== "done") continue;
    }
    const got = await prisma.agentTask.updateMany({ where: { id: c.id, status: "open" }, data: { status: "in_progress", lockedUntil: new Date(now.getTime() + LOCK_MS), lockedBy: runId, startedAt: now, attempts: { increment: 1 } } });
    if (got.count === 1) return c;
  }
  return null;
}

export type TickSummary = { created: number; ran: { id: string; agent: string; kind: string; outcome: string }[]; stopped: string };

/** One scheduler pass: sync definitions, recover crashed runs, schedule due work, then execute the highest priority
 * tasks until the time budget is used. Safe to call concurrently. */
export async function tick(budgetMs = 45000): Promise<TickSummary> {
  const started = Date.now();
  const runId = `tick-${started.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  await syncAgentDefs();
  await recoverStale(new Date());
  const created = await ensureScheduledTasks();
  const ran: TickSummary["ran"] = [];
  let stopped = "queue empty";
  while (Date.now() - started < budgetMs && ran.length < 8) {
    const task = await claimNext(runId, new Date());
    if (!task) break;
    const t0 = Date.now();
    const handler = HANDLERS[task.kind] ?? HANDLERS_EXTRA[task.kind];
    let outcome = "";
    try {
      if (!handler) throw new Error(`no handler for ${task.kind}`);
      const input = task.input ? (JSON.parse(task.input) as Record<string, unknown>) : {};
      const res = await handler({ taskId: task.id, agentKey: task.agentKey as AgentKey, input });
      if (res.ok) {
        await prisma.agentTask.update({ where: { id: task.id }, data: { status: "done", result: JSON.stringify(res.result ?? { summary: res.summary }).slice(0, 8000), finishedAt: new Date(), lockedUntil: null } });
        outcome = `done: ${res.summary}`;
      } else if (res.blocked) {
        await prisma.agentTask.update({ where: { id: task.id }, data: { status: "blocked", failureReason: res.reason, finishedAt: new Date(), lockedUntil: null } });
        await logEvent(task.agentKey as AgentKey, "blocked", `Blocked: ${task.title}`, res.reason, { taskId: task.id });
        outcome = `blocked: ${res.reason}`;
      } else {
        throw new Error(res.reason);
      }
      await prisma.agentRun.create({ data: { agentKey: task.agentKey, taskId: task.id, durationMs: Date.now() - t0, ok: true } });
    } catch (e) {
      const msg = String(e instanceof Error ? e.message : e).slice(0, 300);
      const retry = task.attempts + 1 < 2;
      await prisma.agentTask.update({ where: { id: task.id }, data: retry ? { status: "open", lockedUntil: new Date(Date.now() + 10 * 60 * 1000), lockedBy: null, failureReason: msg } : { status: "failed", failureReason: msg, finishedAt: new Date(), lockedUntil: null } });
      await logEvent(task.agentKey as AgentKey, "error", `${retry ? "Will retry" : "Failed"}: ${task.title}`, msg, { taskId: task.id });
      await prisma.agentRun.create({ data: { agentKey: task.agentKey, taskId: task.id, durationMs: Date.now() - t0, ok: false, error: msg } });
      outcome = `${retry ? "retry" : "failed"}: ${msg}`;
    }
    ran.push({ id: task.id, agent: task.agentKey, kind: task.kind, outcome });
  }
  if (Date.now() - started >= budgetMs) stopped = "time budget used";
  else if (ran.length >= 8) stopped = "task cap reached";
  return { created, ran, stopped };
}
