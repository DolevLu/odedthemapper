import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

/** First-touch marketing attribution. The landing beacon (components/landing/TrackBeacon.tsx) stores a first-party
 * cookie "travi_ft" = JSON {s: source, m: medium, c: campaign, v: visitorId} the first time someone arrives, from
 * utm_source / utm_medium / utm_campaign (or ?ref=<partner code>, or the referrer host). Sign-up and checkout copy
 * it onto the User / Subscription so every purchase has a channel. */
export type FirstTouch = { s?: string; m?: string; c?: string; v?: string };

export async function readFirstTouch(): Promise<FirstTouch | null> {
  try {
    const raw = (await cookies()).get("travi_ft")?.value;
    if (!raw) return null;
    const j = JSON.parse(decodeURIComponent(raw)) as FirstTouch;
    const clip = (x: unknown) => (typeof x === "string" ? x.slice(0, 80) : undefined);
    return { s: clip(j.s), m: clip(j.m), c: clip(j.c), v: clip(j.v) };
  } catch {
    return null;
  }
}

/** Best effort: never blocks sign-up or checkout. */
export async function stampUserAttribution(userId: string): Promise<void> {
  try {
    const ft = await readFirstTouch();
    if (!ft) return;
    await prisma.user.update({
      where: { id: userId },
      data: { firstSource: ft.s ?? "direct", firstMedium: ft.m ?? null, firstCampaign: ft.c ?? null, firstVisitorId: ft.v ?? null },
    });
    if (ft.v) await prisma.trackEvent.create({ data: { visitorId: ft.v, type: "register", path: "/register", source: ft.s ?? "direct", medium: ft.m, campaign: ft.c, userId } });
  } catch {
    // attribution must never break the real flow
  }
}

export async function trackServerEvent(type: "checkout" | "purchase", userId: string, path: string, extra?: { source?: string | null; campaign?: string | null }): Promise<void> {
  try {
    const ft = await readFirstTouch();
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { firstVisitorId: true, firstSource: true, firstCampaign: true } });
    const visitorId = ft?.v ?? u?.firstVisitorId ?? `user:${userId}`;
    await prisma.trackEvent.create({
      data: { visitorId, type, path, source: extra?.source ?? ft?.s ?? u?.firstSource ?? "direct", campaign: extra?.campaign ?? ft?.c ?? u?.firstCampaign ?? null, userId },
    });
  } catch {
    // ignore
  }
}
