import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { formatIls, resolvePlan } from "@/lib/plans";
import { PayMeCheckoutForm } from "./PayMeCheckoutForm";

export default async function PayMeCheckoutPage({
  params,
}: {
  params: Promise<{ subscriptionId: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const { subscriptionId } = await params;
  const subscription = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    include: { destinations: { include: { destination: true } } },
  });

  if (!subscription || subscription.userId !== session.user.id) notFound();
  const isCountry = subscription.planKey === "country";
  const countrySlug = subscription.destinations[0]?.destination.slug;
  const successUrl = isCountry && countrySlug ? `/trip/${countrySlug}` : "/account";
  if (subscription.status === "active") redirect(successUrl);

  const plan = resolvePlan(subscription.planKey)!;
  const cycleLabel = isCountry ? "חד פעמי" : subscription.billingCycle === "monthly" ? "לחודש" : "לשנה";

  return (
    <div className="flex flex-1 items-center justify-center p-6" style={{ background: "#FFFFFF" }}>
      <div className="w-full max-w-md rounded-3xl border border-black/5 bg-white p-8 shadow-xl">
        <p className="text-center text-sm font-medium opacity-60">תשלום מאובטח דרך PayMe</p>
        <h1 className="mt-2 text-center text-2xl font-extrabold">
          {isCountry ? `${subscription.destinations.length > 1 ? "חבילת מפות" : "מפת"} ${subscription.destinations.map((d) => d.destination.name).join(" + ")}` : `מנוי ${plan.name}`}
        </h1>
        <p className="mt-4 text-center text-4xl font-extrabold" style={{ color: "#6D28D9" }}>
          {formatIls(subscription.amountCents)} <span className="text-lg font-medium opacity-60">{cycleLabel}</span>
        </p>

        {subscription.destinations.length > 0 && (
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {subscription.destinations.map((d) => (
              <span key={d.id} className="rounded-full bg-purple-50 px-3 py-1 text-sm font-medium text-purple-700">
                {d.destination.name}
              </span>
            ))}
          </div>
        )}

        <PayMeCheckoutForm
          subscriptionId={subscription.id}
          amountCents={subscription.amountCents}
          currency={subscription.currency}
          planName={plan.name}
          payerEmail={session.user.email ?? ""}
          payerName={session.user.name ?? ""}
          successUrl={successUrl}
        />
      </div>
    </div>
  );
}
