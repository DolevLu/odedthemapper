import { prisma } from "@/lib/prisma";

/** Short, visual "what did each agent do last" data for the dashboard. All from real rows. */

export type Thumb = { type: "image" | "video" | "text" | "link"; url?: string; text?: string; status?: string; title?: string };
export type Latest = { last: { kind: string; title: string; at: Date } | null; thumbs: Thumb[] };

function parse(c: string): Record<string, unknown> {
  try {
    return JSON.parse(c) as Record<string, unknown>;
  } catch {
    return { text: c };
  }
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

export function thumbOf(o: { content: string; status: string; title: string | null; externalUrl: string | null; channel: string }): Thumb {
  const c = parse(o.content);
  const media = str(c.mediaUrl);
  if (media) return { type: /\.(mp4|mov|webm)$/i.test(media) ? "video" : "image", url: media, status: o.status, title: o.title ?? "" };
  const text = str(c.caption) || str(c.body) || str(c.message) || str(c.text) || str(c.hook);
  if (o.externalUrl && !text) return { type: "link", url: o.externalUrl, status: o.status, title: o.title ?? "" };
  return { type: "text", text: text.slice(0, 160), status: o.status, title: o.title ?? "" };
}

export async function getLatestPerAgent(): Promise<Record<string, Latest>> {
  const [events, outbox] = await Promise.all([
    prisma.agentEvent.findMany({ where: { kind: { in: ["done", "observation", "decision", "proposal", "blocked"] } }, orderBy: { createdAt: "desc" }, take: 250 }),
    prisma.agentOutbox.findMany({ orderBy: { createdAt: "desc" }, take: 80 }),
  ]);
  const out: Record<string, Latest> = {};
  const ensure = (k: string) => (out[k] ??= { last: null, thumbs: [] });
  for (const e of events) {
    const l = ensure(e.agentKey);
    if (!l.last) l.last = { kind: e.kind, title: e.title, at: e.createdAt };
  }
  for (const o of outbox) {
    const l = ensure(o.agentKey);
    if (l.thumbs.length < 3 && o.kind !== "document") l.thumbs.push(thumbOf(o));
  }
  return out;
}

/** Latest visual showcase for the overview: items that have media or a real link first. */
export async function getShowcase(take = 8) {
  const rows = await prisma.agentOutbox.findMany({ orderBy: { createdAt: "desc" }, take: 60 });
  const scored = rows.map((o) => ({ o, t: thumbOf(o) })).filter((x) => x.o.kind !== "document");
  scored.sort((a, b) => Number(b.t.type === "image" || b.t.type === "video") - Number(a.t.type === "image" || a.t.type === "video") || Number(b.o.status === "published") - Number(a.o.status === "published") || b.o.createdAt.getTime() - a.o.createdAt.getTime());
  return scored.slice(0, take).map(({ o, t }) => ({ id: o.id, agentKey: o.agentKey, channel: o.channel, kind: o.kind, status: o.status, url: o.externalUrl, at: o.createdAt, thumb: t }));
}
