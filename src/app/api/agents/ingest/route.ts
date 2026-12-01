import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logEvent, remember } from "@/lib/agents/core";
import type { AgentKey } from "@/lib/agents/registry";

export const dynamic = "force-dynamic";

/** The bridge between the cloud runtime and the "hands" that work through the owner's logged in Chrome (scheduled local
 * sessions). The hands claim drafts, publish them, and report back real URLs and metrics here; the dashboard only ever
 * shows what is reported through this door, so a draft is never shown as published. Bearer CRON_SECRET. */

/** Daily ceilings per channel: quality over volume, and well inside each platform's rules. */
const DAILY_LIMIT: Record<string, number> = { instagram: 0 /* owner stopped Instagram posting 2026-12-01 */, tiktok: 1, facebook_group: 4, instagram_dm: 5, facebook_dm: 3, tiktok_dm: 3 };

function auth(request: Request) {
  const s = process.env.CRON_SECRET;
  return !!s && request.headers.get("authorization") === `Bearer ${s}`;
}

function startOfJerusalemDay(): Date {
  const now = new Date();
  const j = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Jerusalem" }));
  j.setHours(0, 0, 0, 0);
  return new Date(j.getTime() + (now.getTime() - new Date(now.toLocaleString("en-US", { timeZone: "Asia/Jerusalem" })).getTime()));
}

/** GET ?view=state : what the hands need to know before working (quotas used today, open drafts, leads to research). */
export async function GET(request: Request) {
  if (!auth(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const since = startOfJerusalemDay();
  const used = await prisma.agentOutbox.groupBy({ by: ["channel"], where: { status: { in: ["approved", "published"] }, OR: [{ publishedAt: { gte: since } }, { status: "approved", createdAt: { gte: since } }] }, _count: { _all: true } });
  const usedMap = Object.fromEntries(used.map((u) => [u.channel, u._count._all]));
  const [drafts, leads] = await Promise.all([
    prisma.agentOutbox.groupBy({ by: ["channel"], where: { status: "draft" }, _count: { _all: true } }),
    prisma.partnerLead.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  // Facebook group registry (travel groups the owner's profile is in, with rules and when each was last posted to)
  const regRows = await prisma.intelItem.findMany({ where: { kind: "fb_group" }, orderBy: { createdAt: "desc" }, take: 300 });
  const seen = new Set<string>();
  const registry = regRows
    .filter((r) => !seen.has(r.subject) && seen.add(r.subject))
    .map((r) => ({ name: r.subject, ...(r.data ? (JSON.parse(r.data) as Record<string, unknown>) : {}) }));
  const posted = await prisma.agentOutbox.findMany({ where: { channel: "facebook_group", status: { in: ["approved", "published"] }, createdAt: { gte: new Date(Date.now() - 7 * 86400000) } }, select: { content: true } });
  const recentUrls = new Set(posted.map((p) => { try { return String((JSON.parse(p.content) as { groupUrl?: string }).groupUrl ?? ""); } catch { return ""; } }).filter(Boolean));
  return NextResponse.json({
    ok: true,
    dailyLimit: DAILY_LIMIT,
    usedToday: usedMap,
    drafts: Object.fromEntries(drafts.map((d) => [d.channel, d._count._all])),
    leads: Object.fromEntries(leads.map((l) => [l.status, l._count._all])),
    fbGroups: { registered: registry.length, notPostedThisWeek: registry.filter((g) => !recentUrls.has(String((g as { url?: string }).url ?? ""))).slice(0, 25) },
  });
}

type Body = Record<string, unknown>;
const str = (v: unknown, n = 2000) => (typeof v === "string" ? v.slice(0, n) : undefined);

export async function POST(request: Request) {
  if (!auth(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await request.json().catch(() => null)) as Body | null;
  if (!b || typeof b.action !== "string") return NextResponse.json({ error: "bad request" }, { status: 400 });

  switch (b.action) {
    // Claim up to N drafts for a channel (marks them in flight so two sessions never post the same one).
    case "claim_outbox": {
      const channel = str(b.channel, 40) ?? "";
      const limit = Math.max(1, Math.min(3, Number(b.limit ?? 1)));
      const since = startOfJerusalemDay();
      const usedToday = await prisma.agentOutbox.count({ where: { channel, status: { in: ["approved", "published"] }, createdAt: { gte: since } } });
      const room = Math.max(0, (DAILY_LIMIT[channel] ?? 1) - usedToday);
      if (room === 0) return NextResponse.json({ ok: true, items: [], note: "daily limit reached for this channel" });
      const items = await prisma.agentOutbox.findMany({ where: { channel, status: "draft" }, orderBy: { createdAt: "asc" }, take: Math.min(limit, room) });
      for (const i of items) await prisma.agentOutbox.update({ where: { id: i.id }, data: { status: "approved" } });
      return NextResponse.json({ ok: true, items: items.map((i) => ({ id: i.id, channel: i.channel, kind: i.kind, title: i.title, content: JSON.parse(i.content), trackingCode: i.trackingCode })) });
    }
    case "outbox_result": {
      const id = str(b.id, 40);
      const status = str(b.status, 20);
      if (!id || !status || !["published", "draft", "rejected"].includes(status)) return NextResponse.json({ error: "bad request" }, { status: 400 });
      const url = str(b.externalUrl, 500);
      if (status === "published" && !url) return NextResponse.json({ error: "published needs the real URL" }, { status: 400 });
      const row = await prisma.agentOutbox.update({ where: { id }, data: { status, externalUrl: url, publishedAt: status === "published" ? new Date() : undefined } });
      await logEvent(row.agentKey as AgentKey, status === "published" ? "done" : "observation", status === "published" ? `Published on ${row.channel} (verified URL): ${row.title ?? row.kind}` : `Outbox item returned as ${status}: ${row.title ?? row.kind}`, url ?? str(b.note));
      return NextResponse.json({ ok: true });
    }
    case "outbox_metrics": {
      const id = str(b.id, 40);
      if (!id) return NextResponse.json({ error: "bad request" }, { status: 400 });
      await prisma.agentOutbox.update({ where: { id }, data: { metrics: JSON.stringify({ ...(typeof b.metrics === "object" ? b.metrics : {}), checkedAt: new Date().toISOString() }) } });
      return NextResponse.json({ ok: true });
    }
    case "outbox_add": {
      const row = await prisma.agentOutbox.create({
        data: { agentKey: str(b.agentKey, 30) ?? "social", channel: str(b.channel, 40) ?? "instagram", kind: str(b.kind, 30) ?? "post", title: str(b.title, 200), content: JSON.stringify(b.content ?? {}), status: str(b.status, 20) ?? "draft", externalUrl: str(b.externalUrl, 500), publishedAt: b.status === "published" ? new Date() : undefined, trackingCode: str(b.trackingCode, 400) },
      });
      return NextResponse.json({ ok: true, id: row.id });
    }
    case "lead_upsert": {
      const handle = str(b.handle, 80);
      const url = str(b.url, 300);
      if (!handle && !url) return NextResponse.json({ error: "a lead needs a real handle or URL" }, { status: 400 });
      const existing = await prisma.partnerLead.findFirst({ where: { OR: [...(handle ? [{ handle }] : []), ...(url ? [{ url }] : [])] } });
      const data = { name: str(b.name, 120) ?? handle ?? url ?? "lead", channel: str(b.channel, 30) ?? "instagram", handle, url, audience: str(b.audience, 300), fitScore: typeof b.fitScore === "number" ? Math.round(b.fitScore) : undefined, notes: str(b.notes, 1000) };
      const row = existing ? await prisma.partnerLead.update({ where: { id: existing.id }, data: { ...data, status: str(b.status, 20) ?? existing.status } }) : await prisma.partnerLead.create({ data: { ...data, status: str(b.status, 20) ?? "found" } });
      if (!existing) await logEvent("partnerships", "done", `New real lead: ${row.name} (${row.channel})`, row.url ?? row.handle ?? undefined);
      return NextResponse.json({ ok: true, id: row.id, created: !existing });
    }
    case "lead_status": {
      const id = str(b.id, 40);
      const status = str(b.status, 20);
      if (!id || !status) return NextResponse.json({ error: "bad request" }, { status: 400 });
      const row = await prisma.partnerLead.update({ where: { id }, data: { status, notes: str(b.notes, 1000) } });
      await logEvent("partnerships", "observation", `Lead ${row.name} is now ${status}`, str(b.notes, 500));
      return NextResponse.json({ ok: true });
    }
    case "event": {
      await logEvent((str(b.agentKey, 30) ?? "system") as AgentKey, (str(b.kind, 20) ?? "observation") as "observation", str(b.title, 200) ?? "event", str(b.detail, 3000));
      return NextResponse.json({ ok: true });
    }
    case "memory": {
      await remember((str(b.scope, 30) ?? "org") as AgentKey, (str(b.kind, 20) ?? "insight") as "insight", str(b.topic, 120) ?? "note", str(b.content, 5000) ?? "", "chrome session", 60);
      return NextResponse.json({ ok: true });
    }
    case "intel": {
      await prisma.intelItem.create({ data: { agentKey: str(b.agentKey, 30) ?? "growth", kind: str(b.kind, 20) ?? "insight", subject: str(b.subject, 120) ?? "note", finding: str(b.finding, 3000) ?? "", data: b.data ? JSON.stringify(b.data) : null, sourceUrl: str(b.sourceUrl, 400) } });
      return NextResponse.json({ ok: true });
    }
    default:
      return NextResponse.json({ error: "unknown action" }, { status: 400 });
  }
}
