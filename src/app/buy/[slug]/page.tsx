import { startCountryCheckout } from "@/lib/buyCountries";

export const dynamic = "force-dynamic";

/** One country, one-time purchase (see lib/buyCountries.ts). Reached by a plain <a> (never a prefetched <Link>)
 * because opening it creates the pending order. */
export default async function BuyCountryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await startCountryCheckout([slug], `/buy/${slug}`);
}
