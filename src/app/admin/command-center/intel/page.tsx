import { prisma } from "@/lib/prisma";
import { Card, SubNav, ago, requireOwner } from "../ui";

export const dynamic = "force-dynamic";

type Facts = { title?: string; description?: string; h1?: string[]; prices?: string[]; ctas?: string[] };

export default async function IntelPage() {
  await requireOwner();
  const [competitors, trends, keywords, insights] = await Promise.all([
    prisma.intelItem.findMany({ where: { kind: "competitor" }, orderBy: { createdAt: "desc" }, take: 40 }),
    prisma.intelItem.findMany({ where: { kind: "trend" }, orderBy: { createdAt: "desc" }, take: 60 }),
    prisma.intelItem.findMany({ where: { kind: "keyword" }, orderBy: { createdAt: "desc" }, take: 24 }),
    prisma.intelItem.findMany({ where: { kind: "insight" }, orderBy: { createdAt: "desc" }, take: 4 }),
  ]);
  const latestComp = new Map<string, (typeof competitors)[number]>();
  for (const c of competitors) if (!latestComp.has(c.subject)) latestComp.set(c.subject, c);
  const latestTrend = new Map<string, (typeof trends)[number]>();
  for (const t of trends) if (!latestTrend.has(t.subject)) latestTrend.set(t.subject, t);
  const trendRows = [...latestTrend.values()].map((t) => ({ t, d: JSON.parse(t.data ?? "{}") as { recent: number; baseline: number; ratio: number } })).sort((a, b) => b.d.ratio - a.d.ratio);
  const seenKw = new Set<string>();
  const kwRows = keywords.filter((k) => !seenKw.has(k.subject) && seenKw.add(k.subject));

  return (
    <div className="mx-auto max-w-6xl" dir="rtl">
      <h1 className="mb-1 text-3xl font-extrabold">מודיעין שוק ומתחרים</h1>
      <p className="mb-4 text-sm text-neutral-500">נאסף ממקורות ציבוריים וחינמיים בלבד: דפי הבית של המתחרים, צפיות בוויקיפדיה (עניין ביעדים), והצעות החיפוש של גוגל. אין כאן נתונים מומצאים. הסוכנים מעדכנים את זה ברקע וקוראים את זה לפני שהם כותבים תוכן.</p>
      <SubNav />

      {insights[0] && (
        <Card title="ניתוח מתחרים אחרון (תובנת סוכן, מסומן כניתוח)" className="mb-5">
          <p className="whitespace-pre-wrap text-sm text-neutral-700" dir="ltr">
            {insights[0].finding}
          </p>
          <p className="mt-2 text-xs text-neutral-400">{ago(insights[0].createdAt)}</p>
        </Card>
      )}

      <Card title="מתחרים: מה הם אומרים עכשיו" className="mb-5">
        <div className="grid gap-3 md:grid-cols-2">
          {[...latestComp.values()].map((c) => {
            const f = JSON.parse(c.data ?? "{}") as Facts;
            return (
              <div key={c.id} className="rounded-2xl border border-black/10 p-4">
                <div className="flex items-center justify-between">
                  <p className="font-extrabold">{c.subject}</p>
                  {c.changed && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">השתנה מאז הסריקה הקודמת</span>}
                </div>
                <p className="mt-1 text-sm font-semibold" dir="ltr">
                  {f.title}
                </p>
                <p className="mt-1 line-clamp-3 text-xs text-neutral-600" dir="ltr">
                  {f.description}
                </p>
                <p className="mt-2 text-xs" dir="ltr">
                  <b>Prices seen:</b> {f.prices?.slice(0, 5).join(", ") || "none on homepage"}
                </p>
                <p className="text-xs" dir="ltr">
                  <b>CTAs:</b> {f.ctas?.slice(0, 4).join(" · ") || "-"}
                </p>
                <p className="mt-1 text-[11px] text-neutral-400">
                  {ago(c.createdAt)} ·{" "}
                  <a href={c.sourceUrl ?? "#"} target="_blank" rel="noreferrer" className="text-[#6D28D9]">
                    מקור
                  </a>
                </p>
              </div>
            );
          })}
          {latestComp.size === 0 && <p className="text-sm text-neutral-500">הסריקה הראשונה תרוץ בקרוב.</p>}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="עניין ביעדים (צפיות בוויקיפדיה, שבוע מול 3 שבועות קודמים)">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-neutral-500">
                <th className="py-1 text-start">יעד</th>
                <th>ליום (השבוע)</th>
                <th>ליום (לפני)</th>
                <th>שינוי</th>
              </tr>
            </thead>
            <tbody>
              {trendRows.map(({ t, d }) => (
                <tr key={t.id} className="border-t border-black/5 text-center">
                  <td className="py-1.5 text-start font-semibold" dir="ltr">
                    {t.subject}
                  </td>
                  <td>{d.recent}</td>
                  <td>{d.baseline}</td>
                  <td className={`font-bold ${d.ratio >= 1.3 ? "text-emerald-700" : d.ratio <= 0.8 ? "text-red-700" : ""}`} dir="ltr">
                    x{d.ratio}
                  </td>
                </tr>
              ))}
              {trendRows.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-3 text-center text-xs text-neutral-500">
                    הסריקה היומית הראשונה עוד לא רצה.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
        <Card title="מה אנשים מקלידים בגוגל (השלמות חיפוש)">
          <ul className="space-y-3 text-sm">
            {kwRows.map((k) => (
              <li key={k.id}>
                <p className="text-xs font-bold text-neutral-500">{k.subject}</p>
                <p>{k.finding.split(" | ").join(" · ")}</p>
              </li>
            ))}
            {kwRows.length === 0 && <li className="text-neutral-500">אין נתונים עדיין.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
