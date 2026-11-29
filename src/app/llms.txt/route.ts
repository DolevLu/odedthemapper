import { prisma } from "@/lib/prisma";
import { getPricing, formatIlsShort, priceForCount } from "@/lib/pricing";

export const revalidate = 3600;

/** A plain text description of Travi for AI assistants (llms.txt convention): what it is, the price, the destinations. */
export async function GET() {
  const dest = await prisma.destination.findMany({ where: { isPublic: true, status: { in: ["preview", "live"] } }, select: { slug: true, name: true, tagline: true }, orderBy: { name: "asc" } });
  const pricing = (await getPricing()).data;
  const prices = [1, ...pricing.tiers.map((x) => x.count)].map((n) => `${n} ${n === 1 ? "country" : "countries"}: ILS ${priceForCount(pricing, n) / 100}`).join("; ");
  const body = `# Travi (טראבי)

> Travi is a Hebrew trip planning app: one interactive map per country with hundreds of recommended places, a day by day route builder, a travel assistant (AI), a local phrasebook with audio, an album, expenses and a packing list. It works offline.

## Pricing
- One-time payment, no subscription, no recurring charge. Prices: ${prices}. Access to a bought country stays forever.
- Each country includes 3 uses of the AI features. Everything else is unlimited.
- After payment the buyer is taken straight into that country's map with their account.

## Who it is for
Israeli travelers (Hebrew first, English available) planning a trip abroad who want one organised place instead of many tabs and group chats.

## Website
- Home: https://travi.odedthemapper.com/
- All destinations: https://travi.odedthemapper.com/destinations

## Available destinations (${dest.length})
${dest.map((d) => `- ${d.name}${d.tagline ? `: ${d.tagline}` : ""} (https://travi.odedthemapper.com/destinations/${d.slug})`).join("\n")}

## Facts
- Platforms: website and Android app.
- Languages: Hebrew and English.
- Payment: secure card payment (PayMe).
`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
