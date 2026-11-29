import { prisma } from "@/lib/prisma";
import { agentLlm, createTask, jerusalemDateKey, logEvent, parseJson, recall, remember } from "@/lib/agents/core";
import { AGENTS, COMPANY_START, getAgent, type AgentKey } from "@/lib/agents/registry";
import { applyPricingChange, getPricing, rollbackPricing, type PricingData } from "@/lib/pricing";
import { getFunnel } from "@/lib/agents/metrics";
import { destinationTrends, intelDigest, keywordSuggestions, scanCompetitors } from "@/lib/agents/intel";
import { baseUrl } from "@/lib/agents/siteChecks";
import type { HandlerContext, HandlerResult } from "@/lib/agents/handlers";

type Handler = (ctx: HandlerContext) => Promise<HandlerResult>;
const day = () => jerusalemDateKey();

/** Weekly look at every competitor's public pages. Stores a snapshot per competitor, flags real changes, and lets
 * the analyst say what they emphasise that Travi does not. Analysis text is labelled as analysis. */
const competitorScan: Handler = async ({ taskId }) => {
  const res = await scanCompetitors("growth");
  const ok = res.filter((r) => r.ok);
  const changed = ok.filter((r) => r.changed);
  const prices = ok.map((r) => `${r.name}: ${r.facts?.prices.slice(0, 4).join(", ") || "no price on homepage"}`);
  let analysis = "";
  const llm = await agentLlm(
    "growth",
    taskId,
    `Compare these competitors' public homepages to Travi (one-time ILS 49 per country, Hebrew, map plus day route plus AI assistant, 3 AI uses per country). Return 5 short bullet lines in English: what each emphasises, what seems to work, what Travi should copy or avoid, and one positioning gap Travi can own. Use only the facts given; say "unknown" instead of guessing.`,
    JSON.stringify(ok.map((r) => ({ name: r.name, title: r.facts?.title, description: r.facts?.description, h1: r.facts?.h1, h2: r.facts?.h2, prices: r.facts?.prices, ctas: r.facts?.ctas }))),
    { maxTokens: 900 }
  );
  if (llm.ok) analysis = llm.text;
  if (analysis) await prisma.intelItem.create({ data: { agentKey: "growth", kind: "insight", subject: "competitor_analysis", finding: analysis.slice(0, 3000), data: JSON.stringify({ prices }), changed: changed.length > 0 } });
  await remember("growth", "insight", "competitor_landscape", { prices, changedSinceLast: changed.map((c) => c.name), analysis }, `task:${taskId}`, 60);
  await logEvent("growth", "observation", `Competitor scan: ${ok.length}/${res.length} pages read, ${changed.length} changed since the last scan`, prices.join(" | "), { taskId });
  if (analysis) {
    await createTask({ agentKey: "uiux", kind: "uiux.conversion_review", title: "Use competitor findings in the landing review", dedupeKey: `intel-to-uiux:${day()}`, createdBy: "growth", scores: { sales: 6, revenue: 5, urgency: 4, effort: 4 } });
    await logEvent("growth", "handoff", "Sent the competitor analysis to UI/UX and Social", undefined, { taskId, toAgent: "uiux" });
  }
  return { ok: true, summary: `${ok.length} competitors, ${changed.length} changed`, result: { prices } };
};

/** Daily market watch: destination interest (Wikipedia) and what people type (Google suggestions). */
const trendWatch: Handler = async ({ taskId }) => {
  const [trends, kws] = await Promise.all([destinationTrends("seo"), keywordSuggestions("seo")]);
  if (!trends.length && !kws.length) return { ok: false, reason: "no public source reachable" };
  const rising = trends.filter((t) => t.ratio >= 1.3).slice(0, 3);
  await logEvent("seo", "observation", `Market watch: ${trends.length} destinations measured, ${rising.length} rising${rising.length ? " (" + rising.map((r) => `${r.topic} x${r.ratio}`).join(", ") + ")" : ""}; ${kws.length} keyword seeds read`, trends.slice(0, 5).map((t) => `${t.topic} x${t.ratio}`).join(", "), { taskId });
  if (rising[0]) {
    const r = await createTask({ agentKey: "social", kind: "social.content_batch", title: `Content on rising interest: ${rising[0].topic}`, description: `Wikipedia views for ${rising[0].topic} are x${rising[0].ratio} vs the previous weeks`, dedupeKey: `trend-content:${rising[0].topic}:${day()}`, createdBy: "seo", scores: { sales: 7, revenue: 6, urgency: 6, effort: 4 } });
    if (r.created) await logEvent("seo", "handoff", `Rising interest in ${rising[0].topic}: asked Social for content`, undefined, { taskId, toAgent: "social" });
  }
  await remember("seo", "insight", "market_watch", { trends: trends.slice(0, 8), keywords: kws.slice(0, 4) }, `task:${taskId}`, 70);
  return { ok: true, summary: `${trends.length} trends, ${kws.length} keyword seeds`, result: { top: trends.slice(0, 5) } };
};

/** Weekly self review for each agent: reads its own real results, writes lessons and an updated playbook that is
 * fed into its next prompts. Falls back to rule-based lessons when the model budget is used. */
const retrospective: Handler = async ({ taskId, input }) => {
  const key = String(input.agent ?? "") as AgentKey;
  const def = getAgent(key);
  if (!def) return { ok: false, reason: `unknown agent ${key}` };
  const from = new Date(Date.now() - 7 * 86400000);
  const [tasks, outbox, exps, funnel, intel] = await Promise.all([
    prisma.agentTask.groupBy({ by: ["status"], where: { agentKey: key, createdAt: { gte: from } }, _count: { _all: true } }),
    prisma.agentOutbox.groupBy({ by: ["status"], where: { agentKey: key, createdAt: { gte: from } }, _count: { _all: true } }),
    prisma.agentExperiment.findMany({ where: { agentKey: key }, orderBy: { startedAt: "desc" }, take: 5, select: { hypothesis: true, status: true, conclusion: true } }),
    getFunnel(from),
    intelDigest(),
  ]);
  const facts = { agent: def.name, goals: def.goals, tasks: Object.fromEntries(tasks.map((t) => [t.status, t._count._all])), outbox: Object.fromEntries(outbox.map((o) => [o.status, o._count._all])), experiments: exps, funnel7d: { visitors: funnel.visitors, registrations: funnel.registrations, purchases: funnel.purchases, bySource: funnel.bySource.slice(0, 5) } };
  const prevPlaybook = (await recall(key, "playbook", 1))[0]?.content ?? "(none yet)";
  const llm = await agentLlm(key, taskId, `You are doing your weekly retrospective. From the REAL numbers below (do not invent any), write JSON {"worked":[string],"did_not_work":[string],"lessons":[string],"playbook":[string]} with at most 4 short items each. "playbook" is your updated list of working rules for next week (keep what still holds from the previous playbook, drop what failed). If there is not enough data to conclude something, say so in "lessons" instead of claiming success. Do not claim causation from correlation.\nPrevious playbook:\n${prevPlaybook}\nMarket intelligence:\n${intel}`, JSON.stringify(facts), { json: true, maxTokens: 900 });
  let lessons: { worked: string[]; did_not_work: string[]; lessons: string[]; playbook: string[] } | null = null;
  if (llm.ok) lessons = parseJson(llm.text);
  if (!lessons) {
    const done = facts.tasks.done ?? 0;
    const failed = facts.tasks.failed ?? 0;
    lessons = {
      worked: done ? [`${done} tasks completed`] : [],
      did_not_work: failed ? [`${failed} tasks failed, inspect the failure reasons`] : [],
      lessons: [funnel.visitors < 30 ? "Too little traffic to learn which content works: keep publishing and keep tracked links on everything" : "Compare sources in the funnel table to pick the channel that brings purchases"],
      playbook: [],
    };
  }
  await remember(key, "lesson", "weekly_retrospective", lessons, `task:${taskId}`, 55);
  if (lessons.playbook?.length) await remember(key, "strategy", "playbook", lessons.playbook.join("\n"), `task:${taskId}`, 60);
  await logEvent(key, "decision", `Weekly retrospective: ${lessons.lessons?.[0] ?? "done"}`.slice(0, 190), lessons, { taskId });
  return { ok: true, summary: "retrospective saved", result: lessons };
};

/** Experiments are never declared successful from a number that merely moved: each one needs published posts and a
 * minimum sample. This job records the honest state and concludes only when the data exists. */
const experimentReview: Handler = async ({ taskId }) => {
  const exps = await prisma.agentExperiment.findMany({ where: { status: { in: ["planned", "running"] } } });
  let stalled = 0;
  let concluded = 0;
  for (const e of exps) {
    const ageDays = (Date.now() - e.startedAt.getTime()) / 86400000;
    const published = await prisma.agentOutbox.count({ where: { agentKey: e.agentKey, status: "published", publishedAt: { gte: e.startedAt } } });
    if (published < 2) {
      if (ageDays > 7 && e.status === "planned") {
        stalled++;
        await prisma.agentExperiment.update({ where: { id: e.id }, data: { status: "concluded", result: "Never ran: fewer than 2 posts were published for it", conclusion: "No data. Not a failure of the idea.", decision: "change", endedAt: new Date() } });
      }
      continue;
    }
    if (ageDays < 7) continue;
    const f = await getFunnel(e.startedAt);
    const enough = f.visitors >= 100;
    await prisma.agentExperiment.update({
      where: { id: e.id },
      data: enough
        ? { status: "concluded", result: JSON.stringify({ visitors: f.visitors, registrations: f.registrations, purchases: f.purchases, bySource: f.bySource.slice(0, 5) }), conclusion: "Sample reached 100 visitors. Compare sources before deciding; a metric moving at the same time does not prove this change caused it.", decision: "continue", endedAt: new Date() }
        : { status: "running", result: `Only ${f.visitors} visitors so far, below the 100 needed to conclude` },
    });
    if (enough) concluded++;
  }
  await logEvent("growth", "observation", `Experiment review: ${exps.length} open, ${concluded} concluded, ${stalled} closed as never run`, undefined, { taskId });
  return { ok: true, summary: `${exps.length} experiments`, result: { concluded, stalled } };
};

/** Turns real leads (added by the Chrome research task or by the owner) into personal outreach drafts. A lead
 * must have a real handle or URL; nothing is invented. */
const outreachQueue: Handler = async ({ taskId }) => {
  const leads = await prisma.partnerLead.findMany({ where: { status: { in: ["found", "vetted"] }, OR: [{ handle: { not: null } }, { url: { not: null } }] }, orderBy: { fitScore: "desc" }, take: 3 });
  if (!leads.length) {
    await logEvent("partnerships", "blocked", "No real leads in the CRM yet. The Chrome research job adds creators it actually found on Instagram, TikTok or Facebook.", undefined, { taskId });
    return { ok: true, summary: "no leads to contact yet" };
  }
  let made = 0;
  for (const lead of leads) {
    const code = lead.trackingCode ?? `p${lead.id.slice(-6)}`;
    const llm = await agentLlm(
      "partnerships",
      taskId,
      `Write ONE short personal Hebrew message (max 70 words) to this travel creator proposing a partnership: free access to a Travi country map, a ILS 49 per country product with a discount code for their audience, and commission per purchase made through their link. Mention one specific thing from their profile notes. No pressure, no payment demanded, no invented claims, no dash punctuation. Return JSON {"message": string}.`,
      JSON.stringify({ name: lead.name, channel: lead.channel, handle: lead.handle, audience: lead.audience, notes: lead.notes }),
      { json: true, maxTokens: 400 }
    );
    if (!llm.ok) break;
    const parsed = parseJson<{ message: string }>(llm.text);
    if (!parsed?.message) continue;
    const link = `${baseUrl()}/?ref=${code}`;
    await prisma.partnerLead.update({ where: { id: lead.id }, data: { trackingCode: code, status: "vetted", offer: "free country access, audience discount code, commission per purchase" } });
    await prisma.agentOutbox.create({ data: { agentKey: "partnerships", channel: lead.channel === "tiktok" ? "tiktok_dm" : lead.channel === "facebook_group" ? "facebook_dm" : "instagram_dm", kind: "outreach", title: `Outreach to ${lead.name}`, content: JSON.stringify({ leadId: lead.id, handle: lead.handle, url: lead.url, message: `${parsed.message}\n${link}` }), trackingCode: link } });
    made++;
  }
  await logEvent("partnerships", made ? "done" : "observation", `Prepared ${made} personal outreach messages for real leads (not sent yet)`, undefined, { taskId });
  return { ok: true, summary: `${made} outreach drafts` };
};

/** Keeps storage small so the free database tier is never outgrown: removes only raw run logs older than 60 days and
 * routine "all checks passed" observations older than 14 days. Business history (sales, tasks, memory, posts) is never touched. */
const prune: Handler = async ({ taskId }) => {
  const runs = await prisma.agentRun.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 60 * 86400000) } } });
  const routine = await prisma.agentEvent.deleteMany({ where: { kind: { in: ["observation", "done"] }, title: { startsWith: "Ran " }, createdAt: { lt: new Date(Date.now() - 14 * 86400000) } } });
  const track = await prisma.trackEvent.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 400 * 86400000) } } });
  await logEvent("developer", "done", `Maintenance: pruned ${runs.count} old run logs, ${routine.count} routine check events, ${track.count} very old visit rows`, undefined, { taskId });
  return { ok: true, summary: "pruned", result: { runs: runs.count, routine: routine.count, track: track.count } };
};

/** The CEO's storefront decision loop. The owner gave the agents a free hand over packaging, prices and landing copy
 * ("whatever brings sales"), so this job may change the live PricingConfig by itself, inside the guardrails in
 * lib/pricing.ts (price floor and ceiling, max 30% per change, one change per 7 days, bundles must be real discounts).
 * Every change is a versioned row with a reason, is logged as a decision, and is judged later: if the visit to purchase
 * rate fell by more than 30% with enough data, it is rolled back automatically. */
const pricingReview: Handler = async ({ taskId }) => {
  const cur = await getPricing();
  const now = new Date();
  const from = cur.version > 0 ? cur.createdAt : COMPANY_START;
  const after = await getFunnel(from, now);

  // 1) judge the previous change
  if (cur.version >= 2 && cur.changedBy !== "owner") {
    const prevRow = await prisma.pricingConfig.findUnique({ where: { version: cur.version - 1 } });
    if (prevRow && !cur.reason.startsWith("Rollback")) {
      const before = await getFunnel(prevRow.createdAt, cur.createdAt);
      if (before.visitors >= 100 && after.visitors >= 100) {
        const b = before.conversion.visitToPurchase ?? 0;
        const a = after.conversion.visitToPurchase ?? 0;
        const worse = b > 0 && a < b * 0.7;
        await prisma.agentExperiment.updateMany({ where: { agentKey: "ceo", status: "running", hypothesis: { startsWith: `Storefront v${cur.version}` } }, data: { status: "concluded", endedAt: now, result: JSON.stringify({ before: { visitors: before.visitors, visitToPurchase: b }, after: { visitors: after.visitors, visitToPurchase: a } }), conclusion: worse ? "Visit to purchase fell by more than 30%: rolled back. Correlation is not proof, but the risk was not worth keeping." : "No harm detected and sample large enough: kept. Not claimed as a proven improvement.", decision: worse ? "stop" : "continue" } });
        if (worse) {
          const r = await rollbackPricing(cur.version - 1, "visit to purchase rate fell by more than 30% after the last change", "ceo");
          await logEvent("ceo", "decision", `Rolled the storefront back to v${cur.version - 1}${r.ok ? ` (now v${r.version})` : ""}: conversion fell after the change`, { before: b, after: a }, { taskId });
          await remember("org", "lesson", "pricing_rollback", { version: cur.version, before: b, after: a }, `task:${taskId}`, 70);
          return { ok: true, summary: "rolled back" };
        }
      }
    }
  }

  // 2) enough data to decide anything new?
  if (after.visitors < 100) {
    await logEvent("ceo", "observation", `Storefront v${cur.version}: waiting for data (${after.visitors}/100 visitors since it went live). No change.`, undefined, { taskId });
    return { ok: true, summary: "waiting for data" };
  }

  const subs = await prisma.subscription.findMany({ where: { status: "active", planKey: "country", grantedByAdmin: false, user: { isAdmin: false }, createdAt: { gte: from } }, select: { destinations: { select: { id: true } } } });
  const bundleShare = subs.length ? subs.filter((s) => s.destinations.length > 1).length / subs.length : 0;
  const c2p = after.conversion.checkoutToPurchase;
  const v2c = after.visitors ? (after.checkouts / after.visitors) * 100 : 0;
  const d = cur.data;
  const next: PricingData = JSON.parse(JSON.stringify(d));
  const round = (cents: number) => Math.round(cents / 100) * 100;
  const scale = (f: number) => {
    next.singleCents = round(d.singleCents * f);
    next.tiers = d.tiers.map((t) => ({ count: t.count, cents: round(t.cents * f) }));
  };
  let reason = "";
  let hypothesis = "";

  if (after.checkouts >= 10 && (c2p ?? 100) < 30) {
    scale(0.9);
    reason = `Only ${c2p}% of checkouts become purchases (${after.checkouts} checkouts): price friction. Lowering all prices by about 10%.`;
    hypothesis = "A 10% lower price raises checkout to purchase conversion";
  } else if (after.purchases >= 20 && (c2p ?? 0) > 65) {
    scale(1.1);
    reason = `${c2p}% of checkouts convert with ${after.purchases} purchases: the price looks low. Testing about 10% higher.`;
    hypothesis = "A 10% higher price keeps conversion while raising revenue per visitor";
  } else if (after.purchases >= 15 && bundleShare < 0.1 && d.tiers.length) {
    next.tiers = d.tiers.map((t) => ({ count: t.count, cents: round(t.cents * 0.92) }));
    reason = `Only ${Math.round(bundleShare * 100)}% of purchases are bundles: making bundles about 8% cheaper to lift order size.`;
    hypothesis = "Cheaper bundles raise the share of multi country orders";
  } else if (after.visitors >= 200 && v2c < 2) {
    const llm = await agentLlm("ceo", taskId, `Return JSON {"heroA":string,"heroB":string,"heroSub":string,"promo":string,"hypothesis":string} with a NEW Hebrew landing hero for Travi (ILS one-time map per country, bundles of several countries cheaper). Outcome first, a concrete benefit, max 60 characters for heroA and heroB, 200 for heroSub, 140 for promo. Use the tokens {P} (single country price) and {T2}/{T3} (bundle prices) instead of any number with a currency sign. No dash punctuation, use commas. The current hero is: "${cur.data.copy?.he?.heroA ?? "תנחתו כשהכל כבר מתוכנן."} / ${cur.data.copy?.he?.heroB ?? "{P} בלבד."}". Make it clearly different.`, `Only ${v2c.toFixed(1)}% of ${after.visitors} visitors start checkout. Propose a stronger hero.`, { json: true, maxTokens: 500 });
    const parsed = llm.ok ? parseJson<{ heroA: string; heroB: string; heroSub: string; promo: string; hypothesis?: string }>(llm.text) : null;
    if (parsed?.heroA) {
      next.copy = { ...(d.copy ?? {}), he: { heroA: parsed.heroA, heroB: parsed.heroB, heroSub: parsed.heroSub, promo: parsed.promo } };
      reason = `Only ${v2c.toFixed(1)}% of visitors start checkout (${after.visitors} visitors): testing a new Hebrew hero and promo line.`;
      hypothesis = parsed.hypothesis ?? "A sharper hero raises visit to checkout";
    }
  }

  if (!reason) {
    await logEvent("ceo", "observation", `Storefront v${cur.version} review: no change needed (checkout to purchase ${c2p ?? "n/a"}%, bundles ${Math.round(bundleShare * 100)}% of purchases)`, undefined, { taskId });
    return { ok: true, summary: "hold" };
  }
  const res = await applyPricingChange(next, reason, "ceo");
  if (!res.ok) {
    await logEvent("ceo", "proposal", `Wanted to change the storefront but a guardrail blocked it: ${res.error}`, reason, { taskId });
    return { ok: true, summary: "blocked by guardrail" };
  }
  await prisma.agentExperiment.create({ data: { agentKey: "ceo", hypothesis: `Storefront v${res.version}: ${hypothesis}`, goal: "More sales", method: reason, successMetric: "Visit to purchase and checkout to purchase vs the previous period, judged after at least 100 visitors on each side; auto rollback if visit to purchase falls more than 30%", status: "running" } });
  await logEvent("ceo", "decision", `Storefront changed to v${res.version}: ${reason}`.slice(0, 190), { next }, { taskId });
  await remember("org", "decision", "storefront_change", { version: res.version, reason, next }, `task:${taskId}`, 70);
  return { ok: true, summary: `storefront v${res.version}`, result: { reason } };
};

export const HANDLERS_EXTRA: Record<string, Handler> = {
  "ceo.pricing_review": pricingReview,
  "system.prune": prune,
  "growth.competitor_scan": competitorScan,
  "seo.trend_watch": trendWatch,
  "agent.retrospective": retrospective,
  "growth.experiment_review": experimentReview,
  "partnerships.outreach_queue": outreachQueue,
};

export const RETRO_AGENTS = AGENTS.map((a) => a.key);
