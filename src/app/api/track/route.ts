import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const TYPES = new Set(["view", "cta"]);
const clip = (x: unknown, n = 80) => (typeof x === "string" && x ? x.slice(0, n) : null);

/** First-party landing beacon. Intentionally tiny: a random visitor id, the page, and where the visit came from.
 * No fingerprinting, no third party. */
export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ ok: false }, { status: 400 });
  const type = clip(b.type, 12);
  const visitorId = clip(b.v, 40);
  const path = clip(b.path, 200);
  if (!type || !TYPES.has(type) || !visitorId || !path) return NextResponse.json({ ok: false }, { status: 400 });
  await prisma.trackEvent
    .create({ data: { visitorId, type, path, source: clip(b.s), medium: clip(b.m), campaign: clip(b.c), ref: clip(b.ref, 200), meta: clip(b.meta, 200) } })
    .catch(() => {});
  return NextResponse.json({ ok: true });
}
