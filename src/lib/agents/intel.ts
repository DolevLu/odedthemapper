import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

/** Real, free, public sources only: competitor homepages (plain HTTP), Wikipedia page views (official REST API,
 * no key) for destination interest, Google search suggestions (public endpoint) for what people type. */

const UA = "TraviResearchBot/1.0 (+https://travi.odedthemapper.com; market research, low volume)";

export const COMPETITORS = [
  { name: "Wanderlog", url: "https://wanderlog.com/" },
  { name: "TripIt", url: "https://www.tripit.com/" },
  { name: "Layla", url: "https://layla.ai/" },
  { name: "Mindtrip", url: "https://mindtrip.ai/" },
  { name: "Roadtrippers", url: "https://roadtrippers.com/" },
  { name: "Visit A City", url: "https://visitacity.com/" },
  { name: "Oded the Mapper", url: "https://www.odedthemapper.com/" },
];

export type PageFacts = { title: string; description: string; h1: string[]; h2: string[]; prices: string[]; ctas: string[]; bytes: number };

function textOf(html: string) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

function decode(s: string) {
  return s.replace(/&amp;/g, "&").replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&nbsp;/g, " ");
}

export function extractFacts(html: string): PageFacts {
  const pick = (re: RegExp) => decode(re.exec(html)?.[1]?.replace(/\s+/g, " ").trim() ?? "");
  const all = (tag: string) => [...html.matchAll(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "gi"))].map((m) => textOf(m[1])).filter(Boolean).slice(0, 6);
  const txt = textOf(html);
  const prices = [...new Set([...txt.matchAll(/(?:[$€£₪]\s?\d[\d,.]*(?:\s?\/\s?(?:mo|month|year|yr))?|\d[\d,.]*\s?(?:USD|EUR|ILS|NIS)|free forever|free plan|\bfree\b)/gi)].map((m) => m[0].toLowerCase()))].slice(0, 10);
  const ctas = [...new Set([...html.matchAll(/<(?:a|button)[^>]*>([^<]{3,40})<\/(?:a|button)>/gi)].map((m) => m[1].trim()).filter((x) => /start|try|get|plan|download|sign|free|create|join|book/i.test(x)))].slice(0, 8);
  return { title: pick(/<title[^>]*>([^<]*)<\/title>/i), description: pick(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i), h1: all("h1"), h2: all("h2"), prices, ctas, bytes: html.length };
}

export const factsHash = (f: PageFacts) => createHash("sha1").update(JSON.stringify({ t: f.title, d: f.description, h1: f.h1, h2: f.h2, p: f.prices, c: f.ctas })).digest("hex").slice(0, 12);

export async function fetchPage(url: string): Promise<{ ok: boolean; status: number; html: string }> {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html" }, signal: AbortSignal.timeout(8000), redirect: "follow" });
    return { ok: res.ok, status: res.status, html: res.ok ? await res.text() : "" };
  } catch {
    return { ok: false, status: 0, html: "" };
  }
}

/** Scans every competitor once, stores one IntelItem per competitor and flags what changed since the last scan. */
export async function scanCompetitors(agentKey: string) {
  const out: { name: string; ok: boolean; changed: boolean; facts?: PageFacts }[] = [];
  const pages = await Promise.all(COMPETITORS.map((c) => fetchPage(c.url)));
  for (let i = 0; i < COMPETITORS.length; i++) {
    const c = COMPETITORS[i];
    const page = pages[i];
    if (!page.ok) {
      out.push({ name: c.name, ok: false, changed: false });
      continue;
    }
    const facts = extractFacts(page.html);
    const hash = factsHash(facts);
    const prev = await prisma.intelItem.findFirst({ where: { kind: "competitor", subject: c.name }, orderBy: { createdAt: "desc" } });
    const prevHash = prev?.data ? (JSON.parse(prev.data) as { hash?: string }).hash : undefined;
    const changed = !!prevHash && prevHash !== hash;
    await prisma.intelItem.create({
      data: {
        agentKey,
        kind: "competitor",
        subject: c.name,
        finding: `${facts.title || c.name} | ${facts.description}`.slice(0, 400),
        data: JSON.stringify({ hash, ...facts }),
        sourceUrl: c.url,
        changed,
      },
    });
    out.push({ name: c.name, ok: true, changed, facts });
  }
  return out;
}

export const TREND_TOPICS = ["Prague", "Budapest", "Italy", "Japan", "Thailand", "Vietnam", "Greece", "Spain", "Portugal", "Croatia", "Poland", "Switzerland", "Austria", "Dubai", "Copenhagen", "France"];

function ymd(d: Date) {
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

/** Wikipedia daily page views per destination: last 7 days average vs the previous 21 days. Official free API. */
export async function destinationTrends(agentKey: string) {
  const end = new Date(Date.now() - 2 * 86400000);
  const start = new Date(end.getTime() - 27 * 86400000);
  const rows: { topic: string; recent: number; baseline: number; ratio: number }[] = [];
  await Promise.all(
    TREND_TOPICS.map(async (t) => {
      try {
        const res = await fetch(`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(t)}/daily/${ymd(start)}/${ymd(end)}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(8000) });
        if (!res.ok) return;
        const j = (await res.json()) as { items: { views: number }[] };
        const v = j.items.map((i) => i.views);
        if (v.length < 14) return;
        const recent = v.slice(-7).reduce((a, b) => a + b, 0) / 7;
        const baseline = v.slice(0, -7).reduce((a, b) => a + b, 0) / (v.length - 7);
        rows.push({ topic: t, recent: Math.round(recent), baseline: Math.round(baseline), ratio: baseline ? Math.round((recent / baseline) * 100) / 100 : 1 });
      } catch {
        // skip this topic
      }
    })
  );
  rows.sort((a, b) => b.ratio - a.ratio);
  for (const r of rows) {
    await prisma.intelItem.create({
      data: { agentKey, kind: "trend", subject: r.topic, finding: `${r.topic}: ${r.recent}/day this week vs ${r.baseline}/day before (x${r.ratio}). Source: Wikipedia page views (interest signal, not Travi data).`, data: JSON.stringify(r), sourceUrl: "https://wikimedia.org/api/rest_v1/", changed: r.ratio >= 1.3 },
    });
  }
  return rows;
}

export const KEYWORD_SEEDS = ["טיול ל", "אפליקציה לתכנון טיול", "מפת טיול", "מסלול טיול ב", "מה לעשות ב", "טיול לפראג", "טיול ליפן", "טיול לבודפשט"];

/** What Hebrew speakers actually type: Google's public search suggestions for each seed. */
export async function keywordSuggestions(agentKey: string) {
  const found: { seed: string; suggestions: string[] }[] = [];
  await Promise.all(
    KEYWORD_SEEDS.map(async (seed) => {
      try {
        const res = await fetch(`https://suggestqueries.google.com/complete/search?client=firefox&hl=he&q=${encodeURIComponent(seed)}`, { headers: { "user-agent": "Mozilla/5.0 (research)" }, signal: AbortSignal.timeout(8000) });
        if (!res.ok) return;
        const j = (await res.json()) as [string, string[]];
        found.push({ seed, suggestions: (j[1] ?? []).slice(0, 8) });
      } catch {
        // skip
      }
    })
  );
  for (const f of found) {
    await prisma.intelItem.create({ data: { agentKey, kind: "keyword", subject: f.seed, finding: f.suggestions.join(" | "), data: JSON.stringify(f), sourceUrl: "https://suggestqueries.google.com/" } });
  }
  return found;
}

/** Compact text of the freshest intelligence, injected into content prompts so agents write from real signals. */
export async function intelDigest(): Promise<string> {
  const since = new Date(Date.now() - 10 * 86400000);
  const [trends, comps, kws] = await Promise.all([
    prisma.intelItem.findMany({ where: { kind: "trend", createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 16 }),
    prisma.intelItem.findMany({ where: { kind: "competitor", createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 7 }),
    prisma.intelItem.findMany({ where: { kind: "keyword", createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 6 }),
  ]);
  const seen = new Set<string>();
  const top = trends.filter((t) => !seen.has(t.subject) && seen.add(t.subject)).sort((a, b) => (JSON.parse(b.data ?? "{}").ratio ?? 0) - (JSON.parse(a.data ?? "{}").ratio ?? 0)).slice(0, 5);
  const lines: string[] = [];
  if (top.length) lines.push("Rising destination interest (Wikipedia views): " + top.map((t) => `${t.subject} x${JSON.parse(t.data ?? "{}").ratio}`).join(", "));
  if (kws.length) lines.push("What Hebrew speakers type: " + kws.map((k) => k.finding.split(" | ").slice(0, 3).join(" / ")).join("; ").slice(0, 400));
  if (comps.length) lines.push("Competitors: " + comps.map((c) => `${c.subject}: ${c.finding.slice(0, 110)}`).join(" || "));
  return lines.length ? lines.join("\n") : "(no market intelligence collected yet)";
}
