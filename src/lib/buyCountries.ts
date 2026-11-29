import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { paymentProvider } from "@/lib/payments";
import { hasAccessToDestination } from "@/lib/access";
import { COUNTRY_FOREVER, PLANS } from "@/lib/plans";
import { getPricing, maxCount, priceForCount } from "@/lib/pricing";
import { readFirstTouch, trackServerEvent } from "@/lib/agents/attribution";

/** Starts a one-time purchase of 1 to BUNDLE_MAX countries in a single order (cheaper per country when bundled).
 * Not signed in -> sign up first and come back; countries already owned are dropped from the order; nothing left to
 * buy -> straight into the platform; otherwise a pending order is created (or the user's identical pending one reused)
 * and the buyer continues to the payment page. After paying they land in the first country's map. */
export async function startCountryCheckout(rawSlugs: string[], returnPath: string): Promise<never> {
  const pricing = (await getPricing()).data;
  const slugs = [...new Set(rawSlugs.map((s) => s.trim().toLowerCase()).filter(Boolean))].slice(0, maxCount(pricing));
  if (slugs.length === 0) redirect("/#destinations");

  const session = await auth();
  if (!session?.user?.id) redirect(`/register?callbackUrl=${encodeURIComponent(returnPath)}`);
  const userId = session.user.id;

  const destinations = await prisma.destination.findMany({ where: { slug: { in: slugs }, isPublic: true, status: { not: "draft" } } });
  if (destinations.length === 0) redirect("/#destinations");
  // keep the order the buyer chose
  destinations.sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug));

  const missing: typeof destinations = [];
  for (const d of destinations) if (!(await hasAccessToDestination(userId, d.id))) missing.push(d);
  if (missing.length === 0) redirect(`/trip/${destinations[0].slug}`);

  const ids = missing.map((d) => d.id).sort();
  const pending = await prisma.subscription.findMany({
    where: { userId, planKey: "country", status: "pending" },
    include: { destinations: { select: { destinationId: true } } },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  const same = pending.find((p) => p.destinations.length === ids.length && p.destinations.every((x) => ids.includes(x.destinationId)));

  const amountCents = priceForCount(pricing, missing.length);
  const ft = await readFirstTouch();
  if (same && same.amountCents !== amountCents) await prisma.subscription.update({ where: { id: same.id }, data: { amountCents } });
  const subscriptionId =
    same?.id ??
    (
      await prisma.subscription.create({
        data: {
          userId,
          planKey: "country",
          billingCycle: "annual", // unused for one-time purchases; kept only to satisfy the column
          status: "pending",
          paymentSessionId: `${process.env.PAYME_API_KEY ? "pay" : "mock"}_${crypto.randomUUID()}`,
          amountCents,
          currency: "ILS",
          currentPeriodEnd: COUNTRY_FOREVER,
          attrSource: ft?.s ?? null,
          attrCampaign: ft?.c ?? null,
          destinations: { create: missing.map((d) => ({ destinationId: d.id })) },
        },
        select: { id: true },
      })
    ).id;

  await trackServerEvent("checkout", userId, returnPath);
  const checkoutUrl = await paymentProvider.createCheckoutUrl({
    subscriptionId,
    planName: `${PLANS.country.name} - ${missing.map((d) => d.name).join(" + ")}`,
    amountCents,
    currency: "ILS",
  });
  redirect(checkoutUrl);
}
