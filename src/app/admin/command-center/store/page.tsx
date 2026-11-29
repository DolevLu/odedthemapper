import { prisma } from "@/lib/prisma";
import { GUARDRAILS, formatIlsShort, getPricing, maxCount, priceForCount, savingsForCount, type PricingData } from "@/lib/pricing";
import { Card, SubNav, ago, requireOwner } from "../ui";
import { rollbackStorefront } from "../actions";

export const dynamic = "force-dynamic";

function summary(d: PricingData) {
  return [`1: ${formatIlsShort(d.singleCents)}`, ...d.tiers.map((t) => `${t.count}: ${formatIlsShort(t.cents)}`)].join(" · ");
}

export default async function StorePage() {
  await requireOwner();
  const [cur, history, exps] = await Promise.all([
    getPricing(),
    prisma.pricingConfig.findMany({ orderBy: { version: "desc" }, take: 30 }),
    prisma.agentExperiment.findMany({ where: { agentKey: "ceo", hypothesis: { startsWith: "Storefront" } }, orderBy: { startedAt: "desc" }, take: 8 }),
  ]);
  const d = cur.data;
  const counts = [1, ...d.tiers.map((t) => t.count)];
  return (
    <div className="mx-auto max-w-5xl" dir="rtl">
      <h1 className="mb-1 text-3xl font-extrabold">חנות וחבילות</h1>
      <p className="mb-4 text-sm text-neutral-500">
        הסוכן הראשי (CEO) רשאי לשנות לבד את המחירים, מבנה החבילות וטקסטי הפתיחה כדי להביא מכירות, בתוך גבולות הבטיחות למטה. כל שינוי נשמר כגרסה עם נימוק, נבדק אחר כך מול הנתונים, ומתבטל אוטומטית אם ההמרה צנחה. בדיקה כל יום ראשון.
      </p>
      <SubNav />

      <Card title={`מה חי באתר עכשיו (גרסה ${cur.version || "ברירת מחדל"})`} className="mb-5">
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {counts.map((n) => (
            <div key={n} className={`rounded-2xl border p-4 text-center ${n === d.highlightCount ? "border-[#6D28D9] bg-[#F5F1FF]" : "border-black/10"}`}>
              <p className="text-xs font-bold text-neutral-500">{n === 1 ? "מדינה אחת" : `${n} מדינות`}</p>
              <p className="text-3xl font-extrabold text-[#6D28D9]">{formatIlsShort(priceForCount(d, n))}</p>
              {n > 1 && (
                <p className="text-[11px] text-neutral-500">
                  {formatIlsShort(Math.round(priceForCount(d, n) / n))} למדינה · חיסכון {formatIlsShort(savingsForCount(d, n))}
                </p>
              )}
              {n === d.highlightCount && <p className="mt-1 text-[11px] font-extrabold text-[#6D28D9]">מודגש כמומלץ</p>}
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-neutral-500">
          נקבע ע״י {cur.changedBy} · {cur.version ? ago(cur.createdAt) : "ברירת מחדל"} · {cur.reason}
        </p>
        {d.copy?.he && (
          <p className="mt-2 rounded-lg bg-neutral-50 p-2 text-sm">
            טקסט פתיחה מוחלף: <b>{d.copy.he.heroA}</b> {d.copy.he.heroB}
          </p>
        )}
      </Card>

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <Card title="גבולות הבטיחות של הסוכן">
          <ul className="list-disc ps-5 text-sm text-neutral-700">
            <li>מחיר מדינה בודדת בין {formatIlsShort(GUARDRAILS.singleMinCents)} ל-{formatIlsShort(GUARDRAILS.singleMaxCents)} (רצפה שמכסה עמלות ו-AI).</li>
            <li>חבילות של 2 עד {GUARDRAILS.maxBundleCount} מדינות, תמיד זולות יותר מקניית כל מדינה בנפרד.</li>
            <li>שינוי אחד זז לכל היותר 30%, ושינוי אחד בשבוע כדי שאפשר יהיה למדוד.</li>
            <li>לא מחליטים בלי לפחות 100 ביקורים מאז השינוי הקודם.</li>
            <li>ירידה של מעל 30% בהמרה אחרי שינוי מבטלת אותו אוטומטית.</li>
            <li>טקסטים: בלי מקפים, ובלי מחירים כתובים ידנית (רק תוויות מחיר חיות).</li>
            <li>גם אתה (הבעלים) יכול לחזור לכל גרסה בלחיצה, בלי מגבלת זמן.</li>
          </ul>
          <p className="mt-2 text-xs text-neutral-400">חבילה מקסימלית כרגע: {maxCount(d)} מדינות.</p>
        </Card>
        <Card title="ניסויי חנות">
          <ul className="space-y-2 text-sm">
            {exps.map((e) => (
              <li key={e.id} className="rounded-xl bg-neutral-50 p-3">
                <p className="font-semibold" dir="auto">
                  {e.hypothesis}
                </p>
                <p className="text-xs text-neutral-500">
                  {e.status} {e.conclusion ? `· ${e.conclusion}` : ""}
                </p>
              </li>
            ))}
            {exps.length === 0 && <li className="text-neutral-500">עוד לא בוצע שינוי. הבדיקה הראשונה תתבצע כשיהיו 100 ביקורים.</li>}
          </ul>
        </Card>
      </div>

      <Card title="היסטוריית שינויים">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-neutral-500">
              <th className="p-2 text-start">גרסה</th>
              <th>מחירים</th>
              <th>מי</th>
              <th>למה</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {history.map((h) => {
              let data: PricingData | null = null;
              try {
                data = JSON.parse(h.config) as PricingData;
              } catch {}
              return (
                <tr key={h.id} className="border-t border-black/5 align-top">
                  <td className="p-2 font-bold">
                    v{h.version}
                    <p className="text-[11px] font-normal text-neutral-400">{ago(h.createdAt)}</p>
                  </td>
                  <td className="text-center text-xs" dir="ltr">
                    {data ? summary(data) : ""}
                  </td>
                  <td className="text-center">{h.changedBy}</td>
                  <td className="max-w-sm p-2 text-xs text-neutral-600" dir="auto">
                    {h.reason}
                  </td>
                  <td>
                    {h.version !== cur.version && (
                      <form action={async () => { "use server"; await rollbackStorefront(h.version); }}>
                        <button className="rounded-full border border-black/15 px-3 py-1 text-xs font-bold hover:border-[#6D28D9]">חזרה לגרסה</button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
            {history.length === 0 && (
              <tr>
                <td colSpan={5} className="p-4 text-neutral-500">
                  עדיין לא נשמרה גרסה. המחירים הם ברירת המחדל: מדינה ₪49, שתי מדינות ₪79, שלוש ₪99.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
