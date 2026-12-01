import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { notifyAdmins } from "@/lib/adminAlerts";
import { agentLlm, createTask, jerusalemDateKey, logEvent, onceKey, parseJson, recall, remember } from "@/lib/agents/core";
import { getFunnel, getGoalProgress } from "@/lib/agents/metrics";
import { baseUrl, runSeoAudit, runSyntheticChecks } from "@/lib/agents/siteChecks";
import { runWeeklyReviews } from "@/lib/agents/reviews";
import { intelDigest } from "@/lib/agents/intel";
import type { AgentKey } from "@/lib/agents/registry";

export type HandlerContext = { taskId: string; agentKey: AgentKey; input: Record<string, unknown> };
export type HandlerResult = { ok: true; summary: string; result?: unknown } | { ok: false; blocked: true; reason: string } | { ok: false; blocked?: false; reason: string };
type Handler = (ctx: HandlerContext) => Promise<HandlerResult>;

const day = () => jerusalemDateKey();
const hash = (s: string) => createHash("sha1").update(s).digest("hex").slice(0, 10);
const pct = (v: number | null) => (v == null ? "n/a" : `${v}%`);

function trackedLink(channel: string, campaign: string) {
  return `${baseUrl()}/?utm_source=${encodeURIComponent(channel)}&utm_medium=${channel === "blog" ? "organic" : "social"}&utm_campaign=${encodeURIComponent(campaign)}`;
}

async function memoryDigest(agent: AgentKey): Promise<string> {
  const [own, org] = await Promise.all([recall(agent, undefined, 5), recall("org", undefined, 5)]);
  const rows = [...own, ...org].map((m) => `- [${m.scope}/${m.kind}] ${m.topic}: ${m.content.slice(0, 300)}`);
  const playbook = (await recall(agent, "playbook", 1))[0];
  const intel = await intelDigest();
  const base = rows.length ? rows.join("\n") : "(no memory yet: this is the first run, nothing has been measured)";
  return `${base}${playbook ? "\nCurrent playbook (your own rules from the last retrospective):\n" + playbook.content : ""}\nMarket intelligence:\n${intel}`;
}

// ───────────────────────── Growth ─────────────────────────
const funnelReport: Handler = async ({ taskId }) => {
  const now = new Date();
  const [d1, d7, goals] = await Promise.all([getFunnel(new Date(now.getTime() - 86400000), now), getFunnel(new Date(now.getTime() - 7 * 86400000), now), getGoalProgress(now)]);
  const gaps: string[] = [];
  if (!d7.trackingStartedAt) gaps.push("No visits have been recorded yet: the first-party tracking beacon has not collected data, so visitors and per-source conversion are unknown.");
  const snapshot = { last24h: d1, last7d: d7, goals };
  await remember("org", "fact", "funnel_snapshot", snapshot, `task:${taskId}`, 95);
  await logEvent("growth", "observation", `Funnel 7d: ${d7.visitors} visitors, ${d7.registrations} registrations, ${d7.checkouts} checkouts, ${d7.purchases} purchases (${(d7.revenueCents / 100).toFixed(0)} ILS)`, { conversion: d7.conversion, gaps }, { taskId });
  for (const g of goals.filter((x) => x.state !== "upcoming")) await logEvent("growth", "observation", `Goal ${g.label}: ${g.sales}/${g.target} sales, ${g.daysLeft} days left, needed pace ${g.neededPerWeek ?? "n/a"}/week, ${g.state === "ended" ? (g.sales >= g.target ? "met" : "missed") : g.onTrack ? "on pace" : "behind pace"}`, undefined, { taskId });
  return { ok: true, summary: "Funnel and goal snapshot saved", result: { d1, d7, goals, gaps } };
};

const leakAnalysis: Handler = async ({ taskId }) => {
  const now = new Date();
  const f = await getFunnel(new Date(now.getTime() - 7 * 86400000), now);
  const c = f.conversion;
  let leak: { stage: string; to: AgentKey; kind: string; why: string } | null = null;
  if (f.visitors < 50) leak = { stage: "traffic", to: "social", kind: "social.content_batch", why: `Only ${f.visitors} visitors in 7 days: traffic is the bottleneck` };
  else if ((c.visitToRegister ?? 0) < 5) leak = { stage: "visit to register", to: "uiux", kind: "uiux.conversion_review", why: `Visit to registration is ${pct(c.visitToRegister)}` };
  else if ((c.checkoutToPurchase ?? 100) < 40 && f.checkouts >= 5) leak = { stage: "checkout to purchase", to: "qa", kind: "qa.synthetic_checks", why: `Only ${pct(c.checkoutToPurchase)} of checkouts become purchases: verify the payment page` };
  else if (f.visitors >= 50) leak = { stage: "register to checkout", to: "uiux", kind: "uiux.conversion_review", why: `Registration to checkout is ${pct(c.registerToCheckout)}` };
  if (!leak) return { ok: true, summary: "Not enough data to identify a leak", result: f };
  const t = await createTask({ agentKey: leak.to, kind: leak.kind, title: `Growth finding: ${leak.stage}`, description: leak.why, dedupeKey: onceKey(leak.kind), createdBy: "growth", scores: { sales: 9, revenue: 8, urgency: 7, effort: 4 } });
  if (t.created) await logEvent("growth", "handoff", `Leak found at "${leak.stage}": opened a task for ${leak.to}`, leak.why, { taskId, toAgent: leak.to });
  await remember("growth", "insight", `leak:${leak.stage}`, leak.why, `task:${taskId}`, 70);
  return { ok: true, summary: `Leak at ${leak.stage}`, result: leak };
};

// ───────────────────────── CEO ─────────────────────────
const dailyReview: Handler = async ({ taskId }) => {
  const now = new Date();
  const [f7, goals] = await Promise.all([getFunnel(new Date(now.getTime() - 7 * 86400000), now), getGoalProgress(now)]);
  const behind = goals.filter((g) => g.state === "active" && !g.onTrack);
  const decisions: string[] = [];
  const open = async (to: AgentKey, kind: string, title: string, why: string, sales: number, urgency: number) => {
    const r = await createTask({ agentKey: to, kind, title, description: why, dedupeKey: onceKey(kind), createdBy: "ceo", scores: { sales, revenue: sales - 1, urgency, effort: 4 } });
    if (r.created) {
      await logEvent("ceo", "handoff", `Opened "${title}" for ${to}`, why, { taskId, toAgent: to });
      decisions.push(`${to}: ${title}`);
    }
  };
  if (f7.visitors < 100) {
    await open("social", "social.content_batch", "Prepare today's content set", "Traffic is too low for any conversion work to matter: more content first", 9, 8);
    await open("community", "community.community_plan", "Prepare valuable community posts", "Traffic is low: organic distribution", 7, 6);
    await open("partnerships", "partnerships.partner_plan", "Refresh partner outreach plan", "Traffic is low: partners bring audiences without ad spend", 8, 6);
  } else if ((f7.conversion.visitToPurchase ?? 0) < 1) {
    await open("uiux", "uiux.conversion_review", "Conversion review of landing and checkout", "There is traffic but almost no purchases: conversion is the bottleneck", 10, 9);
  }
  await open("qa", "qa.synthetic_checks", "Full check of the purchase path", "Daily guarantee that nothing blocks a sale", 9, 7);
  await open("developer", "developer.triage", "Triage bugs and proposals by sales impact", "Daily product queue ranking", 7, 5);

  const verdict = behind.length ? `Behind on: ${behind.map((g) => g.label).join(", ")}` : "On track against all goals";
  await logEvent("ceo", "decision", `Daily review: ${verdict}`, { visitors7d: f7.visitors, purchases7d: f7.purchases, decisions }, { taskId });
  await remember("org", "decision", `daily_review:${day()}`, { verdict, decisions, funnel7d: { visitors: f7.visitors, purchases: f7.purchases } }, `task:${taskId}`, 90);
  return { ok: true, summary: verdict, result: { decisions } };
};

const weeklyReport: Handler = async ({ taskId }) => {
  const reviews = await runWeeklyReviews();
  const now = new Date();
  const [f7, goals] = await Promise.all([getFunnel(new Date(now.getTime() - 7 * 86400000), now), getGoalProgress(now)]);
  const [done, failed, blocked] = await Promise.all([
    prisma.agentTask.count({ where: { status: "done", finishedAt: { gte: new Date(now.getTime() - 7 * 86400000) } } }),
    prisma.agentTask.count({ where: { status: "failed", finishedAt: { gte: new Date(now.getTime() - 7 * 86400000) } } }),
    prisma.agentTask.count({ where: { status: "blocked" } }),
  ]);
  const report = { week: day(), funnel: f7, goals, tasks: { done, failed, blocked }, reviews: reviews.map((r) => ({ agent: r.agentKey, score: r.score, status: r.status })) };
  let narrative = "";
  const llm = await agentLlm("ceo", taskId, "Write a short management summary in English from this real data. Sections: business picture, what worked, main problems, opportunities, plan for next week. Do not invent numbers.", JSON.stringify(report), { maxTokens: 900 });
  if (llm.ok) narrative = llm.text;
  await remember("org", "strategy", `weekly_report:${day()}`, { ...report, narrative }, `task:${taskId}`, 90);
  await logEvent("ceo", "done", `Weekly management report ready (${done} tasks done, ${failed} failed, ${blocked} blocked)`, narrative || "LLM summary unavailable this week; the numbers are in the report", { taskId });
  await notifyAdmins({ title: "📊 Travi weekly report", body: `${f7.purchases} sales this week. ${done} tasks done, ${blocked} blocked.`, url: "/admin/command-center" });
  return { ok: true, summary: "Weekly report saved", result: report };
};

// ───────────────────────── QA ─────────────────────────
const syntheticChecks: Handler = async ({ taskId }) => {
  const results = await runSyntheticChecks();
  const failed = results.filter((r) => !r.ok);
  let newBugs = 0;
  for (const r of results) {
    const fingerprint = `synthetic:${r.id}`;
    const existing = await prisma.bugReport.findUnique({ where: { fingerprint } });
    if (!r.ok) {
      if (!existing) {
        await prisma.bugReport.create({
          data: { title: `Check failed: ${r.id}`, severity: r.severity, area: r.path, steps: `Request ${baseUrl()}${r.path}`, expected: "Healthy response (see check definition)", actual: r.note, environment: "production, automated synthetic check", fingerprint },
        });
        newBugs++;
        if (r.severity === "critical") await notifyAdmins({ title: "🚨 Purchase path problem", body: `${r.id}: ${r.note}`, url: "/admin/command-center" });
      } else {
        await prisma.bugReport.update({ where: { fingerprint }, data: { occurrences: { increment: 1 }, lastSeenAt: new Date(), status: existing.status === "verified" || existing.status === "fixed" ? "open" : existing.status, actual: r.note } });
      }
    } else if (existing && (existing.status === "open" || existing.status === "fixing" || existing.status === "fixed")) {
      await prisma.bugReport.update({ where: { fingerprint }, data: { status: "verified", fixedAt: existing.fixedAt ?? new Date() } });
      await logEvent("qa", "done", `Bug verified fixed: ${r.id}`, r.note, { taskId });
    }
  }
  // real client errors from the last 24h
  const since = new Date(Date.now() - 86400000);
  const errs = await prisma.clientErrorReport.groupBy({ by: ["message"], where: { createdAt: { gte: since } }, _count: { _all: true }, orderBy: { _count: { message: "desc" } }, take: 5 });
  for (const e of errs) {
    const fingerprint = `client:${hash(e.message)}`;
    const ex = await prisma.bugReport.findUnique({ where: { fingerprint } });
    if (!ex) {
      await prisma.bugReport.create({ data: { title: `Client error: ${e.message.slice(0, 90)}`, severity: e._count._all >= 10 ? "high" : "medium", area: "browser", steps: "Reported automatically by real users' browsers (ClientErrorReport)", expected: "No client error", actual: `${e.message} (${e._count._all} times in 24h)`, environment: "production, real users", fingerprint, foundBy: "qa" } });
      newBugs++;
    } else await prisma.bugReport.update({ where: { fingerprint }, data: { occurrences: { increment: e._count._all }, lastSeenAt: new Date() } });
  }
  await logEvent("qa", failed.length ? "observation" : "done", `Ran ${results.length} checks: ${failed.length} failed, ${newBugs} new bugs`, failed.map((f) => `${f.id}: ${f.note}`).join("; ") || "All checks passed", { taskId });
  return { ok: true, summary: `${results.length - failed.length}/${results.length} passed`, result: { failed: failed.map((f) => f.id), newBugs, avgMs: Math.round(results.reduce((s, r) => s + r.ms, 0) / results.length) } };
};

// ───────────────────────── SEO / GEO ─────────────────────────
const seoAudit: Handler = async ({ taskId }) => {
  const { findings, facts } = await runSeoAudit();
  await remember("seo", "fact", "seo_audit_facts", facts, `task:${taskId}`, 90);
  let opened = 0;
  for (const f of findings) {
    const t = await createTask({
      agentKey: "developer",
      kind: "developer.change_proposal",
      title: `SEO: ${f.message}`.slice(0, 190),
      description: f.fix,
      input: { source: "seo", findingId: f.id, severity: f.severity, message: f.message, fix: f.fix },
      dedupeKey: `seo-finding:${f.id}:${jerusalemDateKey().slice(0, 7)}`,
      createdBy: "seo",
      scores: { sales: f.severity === "high" ? 6 : 4, revenue: 4, urgency: f.severity === "high" ? 6 : 3, effort: 3 },
    });
    if (t.created) {
      opened++;
      await logEvent("seo", "handoff", `SEO finding sent to developer: ${f.id}`, f.fix, { taskId, toAgent: "developer" });
    }
  }
  await logEvent("seo", "observation", `Audit finished: ${findings.length} findings (${opened} new proposals for the developer)`, facts, { taskId });
  return { ok: true, summary: `${findings.length} findings`, result: { findings, facts } };
};

const keywordPlan: Handler = async ({ taskId }) => {
  const mem = await memoryDigest("seo");
  const llm = await agentLlm("seo", taskId, `Return JSON: {"ideas":[{"title","keyword","language":"he|en","destination","intent","outline":[string]}]} with 8 article ideas for people planning trips (Hebrew first). Real search intent only, no invented statistics.\nMemory:\n${mem}`, "Plan this week's content.", { json: true, maxTokens: 2200 });
  if (!llm.ok) return { ok: false, blocked: true, reason: `LLM unavailable (${llm.reason})` };
  const parsed = parseJson<{ ideas: { title: string; keyword: string; language: string; destination: string; intent: string; outline: string[] }[] }>(llm.text);
  if (!parsed?.ideas?.length) return { ok: false, reason: "LLM returned no parseable ideas" };
  for (const idea of parsed.ideas.slice(0, 3)) {
    await prisma.agentOutbox.create({ data: { agentKey: "seo", channel: "blog", kind: "article", title: idea.title.slice(0, 200), content: JSON.stringify(idea), trackingCode: trackedLink("blog", `seo-${hash(idea.keyword)}`) } });
  }
  await remember("seo", "strategy", "keyword_ideas", parsed.ideas.map((i) => `${i.keyword} (${i.language})`).join("; "), `task:${taskId}`, 50);
  await logEvent("seo", "done", `Prepared ${Math.min(3, parsed.ideas.length)} article drafts in the Outbox (not published)`, parsed.ideas.map((i) => i.title).join(" | "), { taskId });
  return { ok: true, summary: `${parsed.ideas.length} ideas`, result: parsed.ideas };
};

const geoReadiness: Handler = async ({ taskId }) => {
  const { findings, facts } = await runSeoAudit();
  const geoIds = new Set(["llms-missing", "jsonld-missing", "sitemap-missing", "robots-missing"]);
  const relevant = findings.filter((f) => geoIds.has(f.id));
  for (const f of relevant) {
    const t = await createTask({ agentKey: "developer", kind: "developer.change_proposal", title: `GEO: ${f.message}`.slice(0, 190), description: f.fix, input: { source: "geo", findingId: f.id, severity: f.severity, message: f.message, fix: f.fix }, dedupeKey: `geo-finding:${f.id}:${jerusalemDateKey().slice(0, 7)}`, createdBy: "geo", scores: { sales: 5, revenue: 4, urgency: 4, effort: 3 } });
    if (t.created) await logEvent("geo", "handoff", `GEO gap sent to developer: ${f.id}`, f.fix, { taskId, toAgent: "developer" });
  }
  await logEvent("geo", "observation", `AI readiness: ${4 - relevant.length}/4 basics in place`, { llms: facts.llmsStatus, jsonLd: facts.jsonLd, sitemap: facts.sitemapStatus, robots: facts.robotsStatus }, { taskId });
  return { ok: true, summary: `${relevant.length} gaps`, result: relevant };
};

const geoProbe: Handler = async ({ taskId }) => {
  const qs = ["What is the best app to plan a trip to Prague in Hebrew?", "איזו אפליקציה מומלצת לתכנון טיול בחו״ל עם מפה ומסלול?", "Is there a one-time-payment travel planning app per country?"];
  const llm = await agentLlm("geo", taskId, `Answer each question in at most 2 sentences as a normal assistant would, naming concrete apps you actually know. Return JSON {"answers":[string,string,string]}.`, JSON.stringify(qs), { json: true, maxTokens: 700 });
  if (!llm.ok) return { ok: false, blocked: true, reason: `LLM unavailable (${llm.reason})` };
  const parsed = parseJson<{ answers: string[] }>(llm.text);
  const answers = parsed?.answers ?? [];
  const mentions = answers.map((a) => /travi|טראבי/i.test(a));
  await remember("geo", "fact", "geo_probe", { engine: "Mistral Small via Cloudflare Workers AI (no browsing)", questions: qs, mentioned: mentions, notUsedYet: ["ChatGPT", "Claude", "Perplexity", "Gemini", "any assistant with live search"] }, `task:${taskId}`, 60);
  await logEvent("geo", "observation", `Probe on Mistral (Workers AI): Travi mentioned in ${mentions.filter(Boolean).length}/${qs.length} answers`, "Only Mistral without browsing was tested (the only free model the agents can use). ChatGPT, Claude, Gemini and Perplexity were not tested.", { taskId });
  return { ok: true, summary: `${mentions.filter(Boolean).length}/${qs.length} mentions`, result: { mentions } };
};

// ───────────────────────── Content & community & partners ─────────────────────────
type Draft = { channel: string; kind: string; hook: string; body: string; cta?: string; hashtags?: string[]; visual_brief?: string; experiment_variable?: string; variant?: string };

const contentBatch: Handler = async ({ taskId }) => {
  const mem = await memoryDigest("social");
  const campaign = `daily-${day()}`;
  const llm = await agentLlm(
    "social",
    taskId,
    `Return JSON {"drafts":[{"channel":"instagram|tiktok|facebook_group|linkedin","kind":"reel_script|carousel|post","hook","body","cta","hashtags":[string],"visual_brief","experiment_variable","variant"}]} with exactly 3 original drafts for today, each on a different channel, Hebrew. Show the DESIRED OUTCOME (arriving at the destination with everything planned, no tab chaos), not the product. Hook in the first line, invite comments with a concrete question, mention the one-time price ILS 49 per country only in the call to action. Brand look: white background, black text, purple accent. No invented stats or testimonials. No dash punctuation, use commas.\nWhat we know so far:\n${mem}`,
    "Prepare today's content.",
    { json: true, maxTokens: 2400 }
  );
  if (!llm.ok) return { ok: false, blocked: true, reason: `LLM unavailable (${llm.reason})` };
  const parsed = parseJson<{ drafts: Draft[] }>(llm.text);
  if (!parsed?.drafts?.length) return { ok: false, reason: "LLM returned no parseable drafts" };
  let n = 0;
  for (const d of parsed.drafts.slice(0, 3)) {
    await prisma.agentOutbox.create({ data: { agentKey: "social", channel: d.channel, kind: d.kind, title: d.hook.slice(0, 200), content: JSON.stringify(d), trackingCode: trackedLink(d.channel, campaign) } });
    n++;
  }
  const exp = parsed.drafts.find((d) => d.experiment_variable);
  if (exp) {
    await prisma.agentExperiment.create({
      data: { agentKey: "social", hypothesis: `Variant "${exp.variant ?? "b"}" of ${exp.experiment_variable} gets more visits than the usual version`, goal: "More landing visits from social", method: `Same topic, two ${exp.experiment_variable} variants over a week, tracked by utm_campaign`, successMetric: "Visits and registrations per variant from TrackEvent (needs real posts first)", status: "planned" },
    });
  }
  await logEvent("social", "done", `Prepared ${n} drafts in the Outbox (NOT published)`, parsed.drafts.map((d) => `${d.channel}: ${d.hook}`).join(" | "), { taskId });
  const blockedKey = `blocked-publish:${day()}`;
  const seen = await prisma.agentEvent.findFirst({ where: { agentKey: "social", kind: "blocked", title: { contains: day() } } });
  if (!seen) await logEvent("social", "blocked", `Publishing blocked (${day()}): needs Instagram/TikTok/LinkedIn/YouTube API tokens. Facebook groups have no posting API.`, "Drafts wait in the Outbox. Add platform tokens to publish automatically.", { taskId });
  void blockedKey;
  return { ok: true, summary: `${n} drafts`, result: parsed.drafts };
};

/** Facebook is the main organic channel: one tailored Hebrew value post per real travel group from the registry
 * (groups the hands recorded with their rules). Groups that banned promotion get no link and no price. */
async function groupPosts(taskId: string): Promise<number> {
  const rows = await prisma.intelItem.findMany({ where: { kind: "fb_group" }, orderBy: { createdAt: "desc" }, take: 300 });
  const seen = new Set<string>();
  const groups = rows.filter((r) => !seen.has(r.subject) && seen.add(r.subject)).map((r) => ({ name: r.subject, ...(JSON.parse(r.data ?? "{}") as { url?: string; members?: number; promoAllowed?: boolean; topic?: string }) })).filter((g) => g.url);
  if (!groups.length) return 0;
  const recent = await prisma.agentOutbox.findMany({ where: { channel: "facebook_group", createdAt: { gte: new Date(Date.now() - 7 * 86400000) } }, select: { content: true } });
  const used = new Set(recent.map((r) => { try { return String((JSON.parse(r.content) as { groupUrl?: string }).groupUrl ?? ""); } catch { return ""; } }));
  const pick = groups.filter((g) => !used.has(String(g.url))).sort((a, b) => (b.members ?? 0) - (a.members ?? 0)).slice(0, 3);
  let n = 0;
  for (const g of pick) {
    const link = `${baseUrl()}/?utm_source=facebook_group&utm_medium=social&utm_campaign=${encodeURIComponent((g.name || "group").slice(0, 24))}`;
    const llm = await agentLlm("community", taskId, `Return JSON {"title":string,"body":string,"question":string} with ONE helpful Hebrew post for the Facebook group "${g.name}" (topic: ${g.topic ?? "travel"}). Practical value first (3 short concrete tips for travelers to this place), only facts you are sure are true, a final comment-inviting question. ${g.promoAllowed ? "A single soft last line may mention that Travi has a map for it, nothing more." : "NO mention of any product, app, link or price: this group bans promotion."} Write ONLY in Hebrew. No dash punctuation, use commas. Use emoji bullets, never numbered lists.`, "Write the post.", { json: true, maxTokens: 700 });
    if (!llm.ok) break;
    const parsed = parseJson<{ title: string; body: string; question: string }>(llm.text);
    if (!parsed?.body) continue;
    await prisma.agentOutbox.create({ data: { agentKey: "community", channel: "facebook_group", kind: "post", title: parsed.title.slice(0, 200), content: JSON.stringify({ group: g.name, groupUrl: g.url, promoAllowed: !!g.promoAllowed, title: parsed.title, body: `${parsed.body}${g.promoAllowed ? `\n\n${link}` : ""}\n\n${parsed.question}`, members: g.members }), trackingCode: g.promoAllowed ? link : null } });
    n++;
  }
  return n;
}

const communityPlan: Handler = async ({ taskId }) => {
  const tailored = await groupPosts(taskId);
  if (tailored > 0) {
    await logEvent("community", "done", `Prepared ${tailored} Facebook posts, each written for a specific real group (not posted yet)`, undefined, { taskId });
    return { ok: true, summary: `${tailored} group posts` };
  }
  const campaign = `community-${day()}`;
  const llm = await agentLlm(
    "community",
    taskId,
    `Return JSON {"posts":[{"group_type","title","body","question_for_comments"}],"answers":[{"when_someone_asks","answer"}]} with 2 genuinely helpful posts for Hebrew traveler Facebook groups (practical value first, NO promotion in the body) and 3 reusable helpful answers to common questions. EVERY text value (title, body, question, answer) MUST be written in Hebrew, never in English. Mention Travi only in a final soft line at most once. No invented stats, no facts you are not sure of. No dash punctuation.`,
    "Prepare community material.",
    { json: true, maxTokens: 2000 }
  );
  if (!llm.ok) return { ok: false, blocked: true, reason: `LLM unavailable (${llm.reason})` };
  const parsed = parseJson<{ posts: { group_type: string; title: string; body: string; question_for_comments: string }[]; answers: { when_someone_asks: string; answer: string }[] }>(llm.text);
  if (!parsed?.posts?.length) return { ok: false, reason: "no parseable posts" };
  for (const p of parsed.posts.slice(0, 2)) await prisma.agentOutbox.create({ data: { agentKey: "community", channel: "facebook_group", kind: "post", title: p.title.slice(0, 200), content: JSON.stringify(p), trackingCode: trackedLink("facebook_group", campaign) } });
  for (const a of (parsed.answers ?? []).slice(0, 3)) await prisma.agentOutbox.create({ data: { agentKey: "community", channel: "facebook_group", kind: "reply", title: a.when_someone_asks.slice(0, 200), content: JSON.stringify(a) } });
  await logEvent("community", "done", "Prepared group posts and answers in the Outbox (NOT posted, Facebook groups have no posting API)", undefined, { taskId });
  return { ok: true, summary: "posts and answers prepared", result: parsed };
};

const partnerPlan: Handler = async ({ taskId }) => {
  const leads = await prisma.partnerLead.count();
  const llm = await agentLlm(
    "partnerships",
    taskId,
    `Return JSON {"segments":[{"name","why_fit","where_to_find","offer"}],"vetting_checklist":[string],"outreach":[{"segment","subject","message"}]} for travel creators and bloggers in Hebrew. 4 segments, a short vetting checklist, and 3 PERSONAL outreach drafts with placeholders like [name] and [specific video]. Offers must be free access to a country, a code for their audience, or commission per purchase, never upfront payment. No dash punctuation.`,
    "Plan partner outreach.",
    { json: true, maxTokens: 2200 }
  );
  if (!llm.ok) return { ok: false, blocked: true, reason: `LLM unavailable (${llm.reason})` };
  const parsed = parseJson<{ segments: unknown[]; vetting_checklist: string[]; outreach: { segment: string; subject: string; message: string }[] }>(llm.text);
  if (!parsed?.outreach?.length) return { ok: false, reason: "no parseable outreach" };
  for (const o of parsed.outreach.slice(0, 3)) await prisma.agentOutbox.create({ data: { agentKey: "partnerships", channel: "dm", kind: "outreach", title: o.subject.slice(0, 200), content: JSON.stringify(o) } });
  await remember("partnerships", "strategy", "partner_segments", parsed.segments, `task:${taskId}`, 50);
  await logEvent("partnerships", "done", `Prepared segments, a vetting checklist and ${Math.min(3, parsed.outreach.length)} outreach drafts (NOT sent)`, undefined, { taskId });
  if (leads === 0) await logEvent("partnerships", "blocked", "No real partner leads yet: finding actual creators needs social/search access. Add real leads (name, handle or URL) and they enter the CRM.", undefined, { taskId });
  return { ok: true, summary: "partner plan prepared", result: parsed };
};

// ───────────────────────── Product: developer & UX ─────────────────────────
const developerTriage: Handler = async ({ taskId }) => {
  const bugs = await prisma.bugReport.findMany({ where: { status: { in: ["open", "fixing"] } }, orderBy: [{ lastSeenAt: "desc" }], take: 30 });
  const rank = { critical: 0, high: 1, medium: 2, low: 3 } as Record<string, number>;
  bugs.sort((a, b) => rank[a.severity] - rank[b.severity]);
  for (const b of bugs.slice(0, 5)) {
    const t = await createTask({ agentKey: "developer", kind: "developer.change_proposal", title: `Bug: ${b.title}`.slice(0, 190), description: b.actual, input: { source: "qa", bugId: b.id, severity: b.severity, message: b.title, fix: `Investigate: ${b.actual}` }, dedupeKey: `bug-proposal:${b.id}`, createdBy: "developer", scores: { sales: b.severity === "critical" ? 10 : b.severity === "high" ? 7 : 4, revenue: 5, urgency: b.severity === "critical" ? 10 : 5, effort: 4, risk: 2 } });
    if (t.created) await logEvent("developer", "decision", `Queued bug for a change proposal: ${b.title}`, `severity ${b.severity}`, { taskId });
  }
  await logEvent("developer", "observation", `Triage: ${bugs.length} open bugs (${bugs.filter((b) => b.severity === "critical").length} critical)`, undefined, { taskId });
  return { ok: true, summary: `${bugs.length} open bugs`, result: { open: bugs.length } };
};

const changeProposal: Handler = async ({ taskId, input }) => {
  const msg = String(input.message ?? "");
  const fix = String(input.fix ?? "");
  const llm = await agentLlm("developer", taskId, "Write a concise change proposal: files likely involved, approach, test plan, rollback. Max 120 words. Do not claim anything was changed.", `Problem: ${msg}\nSuggested direction: ${fix}`, { maxTokens: 500 });
  const body = llm.ok ? llm.text : `Direction: ${fix}`;
  await logEvent("developer", "proposal", `Proposal (NOT applied): ${msg}`.slice(0, 190), body, { taskId });
  await remember("developer", "fact", `proposal:${String(input.findingId ?? input.bugId ?? "")}`, { msg, body }, `task:${taskId}`, 60);
  return { ok: false, blocked: true, reason: "Proposal written. Code changes are applied through a reviewed branch with tests and rollback (Claude Code session), not from this runtime." };
};

const conversionReview: Handler = async ({ taskId }) => {
  const now = new Date();
  const f = await getFunnel(new Date(now.getTime() - 14 * 86400000), now);
  const mem = await memoryDigest("uiux");
  const llm = await agentLlm("uiux", taskId, `Return JSON {"experiments":[{"hypothesis","metric","change","decision_rule","min_visitors"}]} with 2 conversion experiments for the landing/checkout based on this real funnel. Each needs a hypothesis, one metric, a decision rule and a minimum sample. Do not claim results.\nMemory:\n${mem}`, JSON.stringify({ visitors: f.visitors, registrations: f.registrations, checkouts: f.checkouts, purchases: f.purchases, conversion: f.conversion }), { json: true, maxTokens: 1200 });
  if (!llm.ok) return { ok: false, blocked: true, reason: `LLM unavailable (${llm.reason})` };
  const parsed = parseJson<{ experiments: { hypothesis: string; metric: string; change: string; decision_rule: string; min_visitors: number }[] }>(llm.text);
  if (!parsed?.experiments?.length) return { ok: false, reason: "no parseable experiments" };
  for (const e of parsed.experiments.slice(0, 2)) {
    const exists = await prisma.agentExperiment.findFirst({ where: { agentKey: "uiux", hypothesis: e.hypothesis } });
    if (!exists) await prisma.agentExperiment.create({ data: { agentKey: "uiux", hypothesis: e.hypothesis, goal: "Higher conversion", method: e.change, successMetric: `${e.metric}; ${e.decision_rule}; at least ${e.min_visitors} visitors per variant`, status: "planned" } });
  }
  await logEvent("uiux", "proposal", `Planned ${Math.min(2, parsed.experiments.length)} conversion experiments (not run yet)`, parsed.experiments.map((e) => e.hypothesis).join(" | "), { taskId });
  return { ok: true, summary: "experiments planned", result: parsed.experiments };
};

export const HANDLERS: Record<string, Handler> = {
  "ceo.daily_review": dailyReview,
  "ceo.weekly_report": weeklyReport,
  "growth.funnel_report": funnelReport,
  "growth.leak_analysis": leakAnalysis,
  "qa.synthetic_checks": syntheticChecks,
  "seo.seo_audit": seoAudit,
  "seo.keyword_plan": keywordPlan,
  "geo.readiness": geoReadiness,
  "geo.probe": geoProbe,
  "social.content_batch": contentBatch,
  "community.community_plan": communityPlan,
  "partnerships.partner_plan": partnerPlan,
  "developer.triage": developerTriage,
  "developer.change_proposal": changeProposal,
  "uiux.conversion_review": conversionReview,
};
