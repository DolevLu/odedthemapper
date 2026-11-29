import { prisma } from "@/lib/prisma";
import { getAgent, type AgentKey } from "@/lib/agents/registry";
import { formatIlsShort, getPricing, priceForCount } from "@/lib/pricing";

export type EventKind = "done" | "observation" | "proposal" | "blocked" | "handoff" | "decision" | "error";

/** Honest activity log: "done" only for a verified action, "proposal" for anything not executed. */
export async function logEvent(agentKey: AgentKey | "system", kind: EventKind, title: string, detail?: unknown, opts?: { taskId?: string; toAgent?: string }) {
  await prisma.agentEvent.create({
    data: {
      agentKey,
      kind,
      title: title.slice(0, 200),
      detail: detail == null ? null : typeof detail === "string" ? detail.slice(0, 4000) : JSON.stringify(detail).slice(0, 4000),
      taskId: opts?.taskId,
      toAgent: opts?.toAgent,
    },
  });
}

/** Append-only memory. scope "org" is the shared company memory. */
export async function remember(scope: AgentKey | "org", kind: "fact" | "insight" | "decision" | "strategy" | "lesson", topic: string, content: unknown, source?: string, confidence = 60) {
  await prisma.agentMemory.create({
    data: { scope, kind, topic: topic.slice(0, 120), content: typeof content === "string" ? content.slice(0, 6000) : JSON.stringify(content).slice(0, 6000), source, confidence },
  });
}

export async function recall(scope: AgentKey | "org", topic?: string, take = 8) {
  return prisma.agentMemory.findMany({ where: { scope, ...(topic ? { topic } : {}) }, orderBy: { createdAt: "desc" }, take });
}

export type TaskInput = {
  agentKey: AgentKey;
  kind: string;
  title: string;
  description?: string;
  input?: unknown;
  dedupeKey?: string;
  dueAt?: Date;
  createdBy?: AgentKey | "system";
  dependsOnId?: string;
  scores?: { revenue?: number; sales?: number; urgency?: number; effort?: number; risk?: number };
};

/** Priority 0..100: favors revenue and sales impact and urgency, discounts effort and risk. */
export function scoreTask(s: NonNullable<TaskInput["scores"]>): number {
  const raw = (s.sales ?? 0) * 4 + (s.revenue ?? 0) * 3 + (s.urgency ?? 0) * 2 - (s.effort ?? 5) * 0.5 - (s.risk ?? 0) * 0.5;
  return Math.max(0, Math.min(100, Math.round((raw / 90) * 100 + 10)));
}

/** Creates a task unless one with the same dedupeKey already exists (idempotent: prevents duplicate work). */
export async function createTask(t: TaskInput): Promise<{ id: string; created: boolean }> {
  if (t.dedupeKey) {
    const ex = await prisma.agentTask.findUnique({ where: { dedupeKey: t.dedupeKey }, select: { id: true } });
    if (ex) return { id: ex.id, created: false };
  }
  const sc = t.scores ?? {};
  const row = await prisma.agentTask.create({
    data: {
      agentKey: t.agentKey,
      kind: t.kind,
      title: t.title.slice(0, 200),
      description: t.description,
      input: t.input == null ? null : JSON.stringify(t.input),
      dedupeKey: t.dedupeKey,
      dueAt: t.dueAt,
      createdBy: t.createdBy ?? "system",
      dependsOnId: t.dependsOnId,
      priority: scoreTask(sc),
      revenueScore: sc.revenue ?? 0,
      salesImpact: sc.sales ?? 0,
      urgency: sc.urgency ?? 0,
      effort: sc.effort ?? 5,
      risk: sc.risk ?? 0,
    },
    select: { id: true },
  });
  return { id: row.id, created: true };
}

// ───────── LLM with a hard budget ─────────
/** Total model calls per Jerusalem day across all agents. The owner's rule is no paid actions, so this is a hard cap. */
export const LLM_DAILY_BUDGET = 60;

/** The agents' model: Cloudflare Workers AI on the owner's FREE Cloudflare plan, reached through the free Worker
 * "travi-agents-scheduler" (/llm). On the free plan Cloudflare stops serving when the daily free allowance is used, it
 * cannot bill. The paid Gemini key is deliberately NOT used by agents anymore. */
const LLM_URL = process.env.AGENTS_LLM_URL || "https://travi-agents-scheduler.dolevgames.workers.dev/llm";

function dayStart(): Date {
  const now = new Date();
  const j = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Jerusalem" }));
  j.setHours(0, 0, 0, 0);
  const offset = now.getTime() - new Date(now.toLocaleString("en-US", { timeZone: "Asia/Jerusalem" })).getTime();
  return new Date(j.getTime() + offset);
}

export async function llmCallsToday(): Promise<number> {
  const r = await prisma.agentRun.aggregate({ _sum: { llmCalls: true }, where: { createdAt: { gte: dayStart() } } });
  return r._sum.llmCalls ?? 0;
}

export type LlmResult = { ok: true; text: string } | { ok: false; reason: "no_key" | "budget" | "failed" };

/** One budgeted model call for an agent. Counts against the daily budget and the agent's weekly allowance; writes
 * the AgentRun row so cost and usage are visible. Returns ok:false (never throws) when blocked or failed. */
export async function agentLlm(agentKey: AgentKey, taskId: string | null, system: string, user: string, opts?: { json?: boolean; maxTokens?: number }): Promise<LlmResult> {
  const secret = process.env.CRON_SECRET;
  if (!secret) return { ok: false, reason: "no_key" };
  const def = getAgent(agentKey);
  const weekAgo = new Date(Date.now() - 7 * 86400000);
  const [today, weekly] = await Promise.all([
    llmCallsToday(),
    prisma.agentRun.aggregate({ _sum: { llmCalls: true }, where: { agentKey, createdAt: { gte: weekAgo } } }),
  ]);
  if (today >= LLM_DAILY_BUDGET || (weekly._sum.llmCalls ?? 0) >= (def?.permissions.weeklyLlmCalls ?? 10)) return { ok: false, reason: "budget" };

  const live = (await getPricing()).data;
  const liveLine = `LIVE STOREFRONT (always use these, they override any older price mentioned elsewhere): one country ${formatIlsShort(live.singleCents)}${live.tiers.map((x) => `, ${x.count} countries ${formatIlsShort(priceForCount(live, x.count))}`).join("")}. One-time payment, access forever, 3 AI uses per country.`;
  const started = Date.now();
  let text = "";
  let ok = false;
  let tokensIn = 0;
  let tokensOut = 0;
  let error: string | undefined;
  try {
    const res = await fetch(LLM_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "content-type": "application/json" },
      body: JSON.stringify({ system: `${def?.systemPrompt ?? ""}\n\n${liveLine}\n\n${system}${opts?.json ? "\n\nReturn ONLY valid JSON, no markdown fences, no commentary." : ""}`, user, maxTokens: opts?.maxTokens ?? 1200 }),
      signal: AbortSignal.timeout(25000),
    });
    const j = (await res.json().catch(() => null)) as { ok?: boolean; text?: string; error?: string; usage?: { prompt_tokens?: number; completion_tokens?: number } } | null;
    if (res.ok && j?.ok && j.text) {
      text = j.text;
      tokensIn = j.usage?.prompt_tokens ?? 0;
      tokensOut = j.usage?.completion_tokens ?? 0;
      ok = true;
    } else {
      error = `workers-ai status ${res.status}: ${j?.error ?? "no text"}`.slice(0, 200);
    }
  } catch (e) {
    error = String(e).slice(0, 200);
  }
  await prisma.agentRun.create({ data: { agentKey, taskId, model: "workers-ai:mistral-small-3.1", llmCalls: 1, tokensIn, tokensOut, durationMs: Date.now() - started, ok, error } });
  return ok ? { ok: true, text } : { ok: false, reason: "failed" };
}

export function parseJson<T>(text: string): T | null {
  try {
    const cleaned = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

/** One key per task kind per time slot, shared by the scheduler, the CEO and every agent that asks for the same job,
 * so the same work is never queued twice (hourly kinds use the hour as the slot, everything else the day). */
export function onceKey(kind: string, now = new Date()): string {
  const date = jerusalemDateKey(now);
  return kind === "qa.synthetic_checks" ? `once:${kind}:${date}T${String(jerusalemHour(now)).padStart(2, "0")}` : `once:${kind}:${date}`;
}

export function jerusalemDateKey(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(d);
}
export function jerusalemHour(d = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", hour: "numeric", hourCycle: "h23" }).format(d)) % 24;
}
export function jerusalemWeekday(d = new Date()): number {
  const w = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", weekday: "short" }).format(d);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(w);
}
