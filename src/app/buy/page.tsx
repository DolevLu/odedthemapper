import { startCountryCheckout } from "@/lib/buyCountries";

export const dynamic = "force-dynamic";

/** Bundle purchase: /buy?c=prague,budapest (up to 3 countries, cheaper per country, one payment). */
export default async function BuyBundlePage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c = "" } = await searchParams;
  const slugs = c.split(",").filter(Boolean);
  await startCountryCheckout(slugs, `/buy?c=${encodeURIComponent(slugs.join(","))}`);
}
