import { prisma } from "@/lib/prisma";
import { Card, StatusBadge, SubNav, ago, requireOwner } from "../ui";

export const dynamic = "force-dynamic";

type Report = { week?: string; funnel?: { visitors: number; registrations: number; checkouts: number; purchases: number; revenueCents: number }; goals?: { label: string; sales: number; target: number; state: string }[]; tasks?: { done: number; failed: number; blocked: number }; narrative?: string };

export default async function ReportsPage() {
  await requireOwner();
  const [mems, reviews] = await Promise.all([
    prisma.agentMemory.findMany({ where: { scope: "org", topic: { startsWith: "weekly_report" } }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.agentReview.findMany({ orderBy: [{ weekStart: "desc" }, { agentKey: "asc" }], take: 60 }),
  ]);
  return (
    <div className="mx-auto max-w-5xl" dir="rtl">
      <h1 className="mb-4 text-3xl font-extrabold">דוחות הנהלה וציוני ביצועים</h1>
      <SubNav />
      <div className="mb-8 flex flex-col gap-4">
        {mems.map((m) => {
          let r: Report = {};
          try {
            r = JSON.parse(m.content) as Report;
          } catch {}
          return (
            <Card key={m.id} title={`דוח שבועי · ${r.week ?? m.topic} · ${ago(m.createdAt)}`}>
              {r.funnel && (
                <p className="mb-2 text-sm">
                  ביקורים {r.funnel.visitors} · הרשמות {r.funnel.registrations} · התחילו תשלום {r.funnel.checkouts} · רכישות <b>{r.funnel.purchases}</b> · הכנסה ₪{(r.funnel.revenueCents / 100).toFixed(0)}
                </p>
              )}
              {r.goals && (
                <p className="mb-2 text-sm">
                  {r.goals.filter((g) => g.state !== "upcoming").map((g) => `${g.label}: ${g.sales}/${g.target}`).join(" · ")}
                </p>
              )}
              {r.tasks && (
                <p className="mb-2 text-sm">
                  משימות: {r.tasks.done} הושלמו · {r.tasks.failed} נכשלו · {r.tasks.blocked} חסומות
                </p>
              )}
              {r.narrative && <p className="whitespace-pre-wrap text-sm text-neutral-700" dir="ltr">{r.narrative}</p>}
            </Card>
          );
        })}
        {mems.length === 0 && <p className="text-sm text-neutral-500">הדוח השבועי הראשון ייווצר בשבת בערב (או בהרצה ידנית).</p>}
      </div>

      <h2 className="mb-3 text-xl font-extrabold">ציוני ביצועים שבועיים</h2>
      <p className="mb-3 text-xs text-neutral-500">חלוקה: 35% תוצאות עסקיות · 25% עמידה ביעדים · 15% איכות · 15% יוזמה ולמידה · 10% שיתוף פעולה. רכיב שאי אפשר למדוד בכנות לא נכלל, ומשימות שחסומות בגלל חוסר אינטגרציה לא נספרות לרעת הסוכן.</p>
      <div className="flex flex-col gap-3">
        {reviews.map((r) => {
          let b: { components?: Record<string, { value: number | null; note: string }> } = {};
          try {
            b = JSON.parse(r.breakdown);
          } catch {}
          return (
            <Card key={r.id}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-extrabold">{r.agentKey}</span>
                <span className="text-xs text-neutral-500">{r.weekStart.toLocaleDateString("he-IL")}</span>
                <span className="text-2xl font-extrabold text-[#6D28D9]" dir="ltr">{r.score ?? "n/a"}</span>
                <StatusBadge status={r.status} />
              </div>
              <ul className="mt-2 grid gap-1 text-xs text-neutral-600 md:grid-cols-2">
                {Object.entries(b.components ?? {}).map(([k, v]) => (
                  <li key={k}>
                    <b>{k}</b>: {v.value ?? "n/a"} · {v.note}
                  </li>
                ))}
              </ul>
              {r.recommendations && <p className="mt-2 whitespace-pre-line text-xs font-semibold">המלצות: {r.recommendations}</p>}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
