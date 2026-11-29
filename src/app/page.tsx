import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { resolveDefaultDestination } from "@/lib/access";
import type { Metadata } from "next";
import { getLang } from "@/lib/i18n/server";
import { LandingPage } from "@/components/landing/LandingPage";

export async function generateMetadata(): Promise<Metadata> {
  const he = (await getLang()) === "he";
  const title = he ? "טראבי | מפת טיול, מסלול יום אחרי יום ועוזר חכם לכל מדינה, ₪49 חד פעמי" : "Travi | Trip map, day by day route and AI assistant for any country, one-time ₪49";
  const description = he
    ? "תנחתו בחו״ל כשהכל כבר מתוכנן. מפה עם מאות נקודות מומלצות, מסלול יום אחרי יום, שיחון ועוזר AI לכל מדינה, בתשלום אחד של ₪49 וגישה לתמיד. בלי מנוי."
    : "Land abroad with everything planned. A map with hundreds of recommended places, a day by day route, a phrasebook and an AI assistant for every country, for one payment of ₪49, yours forever. No subscription.";
  return {
    title,
    description,
    alternates: { canonical: "https://travi.odedthemapper.com/" },
    openGraph: { title, description, url: "https://travi.odedthemapper.com/", siteName: he ? "טראבי" : "Travi", type: "website", locale: he ? "he_IL" : "en_US" },
    twitter: { card: "summary_large_image", title, description },
  };
}

// The public landing page. Anyone who already owns a country goes straight into their map; everyone else sees
// destinations, prices and screenshots only - the platform itself opens after buying a country (see /buy/[slug]).
export default async function Home() {
  const session = await auth();
  if (session?.user?.id) {
    const resolved = await resolveDefaultDestination(session.user.id);
    if (resolved && resolved.accessLevel !== "none") redirect(`/trip/${resolved.slug}`);
  }
  return <LandingPage />;
}
