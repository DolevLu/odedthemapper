import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { AGENTS } from "@/lib/agents/registry";
import { getFunnel, getGoalProgress } from "@/lib/agents/metrics";
import { llmCallsToday, LLM_DAILY_BUDGET } from "@/lib/agents/core";
import { getAgentStats, getDailySeries, getFacebookPanel, getTotals } from "@/lib/agents/stats";
import { Card, Stat, StatusBadge, SubNav, ago, requireOwner } from "./ui";
import { RunNowButton } from "./RunNowButton";
import { GoalRing, LiveFeed, MiniBars, Spark, TrendChart } from "./widgets";
import { getLatestPerAgent, getShowcase } from "@/lib/agents/latest";
import { Tile } from "./visuals";
import { heSummary } from "@/lib/agents/heSummary";

export const dynamic = "force-dynamic";

const ils = (c: number) => `₪${(c / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

export default async function CommandCenterPage() {
  await requireOwner();
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  const fb = await getFacebookPanel();
  const [today, week, goals, series, stats, totals, defs, reviews, events, blocked, llmToday, lastRun, running, latest, showcase] = await Promise.all([
    getFunnel(startOfDay, now),
    getFunnel(new Date(now.getTime() - 7 * 86400000), now),
    getGoalProgress(now),
    getDailySeries(14),
    getAgentStats(),
    getTotals(),
    prisma.agentDef.findMany(),
    prisma.agentReview.findMany({ orderBy: { weekStart: "desc" }, take: 30 }),
    prisma.agentEvent.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.agentTask.findMany({ where: { status: "blocked" }, orderBy: { finishedAt: "desc" }, take: 6 }),
    llmCallsToday(),
    prisma.agentRun.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.agentTask.findMany({ where: { status: "in_progress" }, select: { agentKey: true, title: true } }),
    getLatestPerAgent(),
    getShowcase(8),
  ]);
  const defMap = new Map(defs.map((d) => [d.key, d]));
  const reviewMap = new Map<string, (typeof reviews)[number]>();
  for (const r of reviews) if (!reviewMap.has(r.agentKey)) reviewMap.set(r.agentKey, r);
  const alive = lastRun && now.getTime() - lastRun.createdAt.getTime() < 40 * 60 * 1000;
  const active = goals.find((g) => g.state === "active") ?? goals[goals.length - 1];
  const initialFeed = JSON.parse(JSON.stringify({ events, totals, running, lastRun: lastRun?.createdAt ?? null }));

  const kpis = [
    { label: "ביקורים", key: "visitors", value: week.visitors, sub: `היום ${today.visitors}`, color: "#6D28D9" },
    { label: "הרשמות", key: "registrations", value: week.registrations, sub: `היום ${today.registrations}`, color: "#8B5CF6" },
    { label: "התחילו תשלום", key: "checkouts", value: week.checkouts, sub: `היום ${today.checkouts}`, color: "#A78BFA" },
    { label: "רכישות", key: "purchases", value: week.purchases, sub: `${ils(week.revenueCents)} הכנסה`, color: "#111111" },
  ];
  const counters: [string, number | string][] = [
    ["משימות שהושלמו", totals.tasksDone],
    ["אירועים ביומן", totals.events],
    ["ריצות סוכנים", totals.runs],
    ["קריאות AI", totals.llmCalls],
    ["פריטי תוכן שהוכנו", totals.outbox],
    ["פורסמו בפועל", totals.published],
    ["לידים אמיתיים", totals.leads],
    ["שותפויות שנסגרו", totals.deals],
    ["ניסויים", totals.exps],
    ["תובנות בזיכרון", totals.mems],
    ["ממצאי מודיעין", totals.intel],
    ["באגים שנסגרו", totals.bugsFixed],
  ];

  return (
    <div className="mx-auto max-w-7xl" dir="rtl">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Travi Command Center</h1>
        <div className="flex items-center gap-3 text-sm">
          <span className={`rounded-full px-3 py-1 font-bold ${alive ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
            {alive ? "● המערכת פעילה 24/7" : "אין פעילות בזמן האחרון"} · ריצה אחרונה {ago(lastRun?.createdAt)}
          </span>
          <RunNowButton />
        </div>
      </div>
      <p className="mb-5 text-sm text-neutral-500">
        הצוות עובד ברקע ברציפות עד שמגיעים ליעדי המכירות. כל אירוע משקף פעולה אמיתית או מסומן כהצעה / חסימה. קריאות AI היום: {llmToday}/{LLM_DAILY_BUDGET} (תקרה קשיחה, עלות 0).
      </p>
      <SubNav />

      <div className="mb-5 grid gap-4 lg:grid-cols-[260px_1fr]">
        <Card>
          <GoalRing sales={active.sales} target={active.target} label={active.label} daysLeft={active.daysLeft} pace={active.neededPerWeek} />
          <div className="mt-4 flex flex-col gap-1.5">
            {goals.map((g) => (
              <div key={g.key} className="flex items-center justify-between text-xs">
                <span className={g.key === active.key ? "font-extrabold" : "text-neutral-500"}>{g.label}</span>
                <span dir="ltr" className="font-bold">
                  {g.sales} / {g.target} {g.state === "upcoming" ? "·" : g.onTrack ? "✓" : "↓"}
                </span>
              </div>
            ))}
          </div>
        </Card>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.key} className="rounded-2xl border border-black/10 bg-white p-4">
              <p className="text-xs font-bold text-neutral-500">{k.label} · 7 ימים</p>
              <p className="mt-1 text-4xl font-extrabold" dir="ltr" style={{ color: k.color }}>
                {k.value}
              </p>
              <p className="text-xs text-neutral-500">{k.sub}</p>
              <Spark data={series} dataKey={k.key} color={k.color} />
            </div>
          ))}
        </div>
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <Card title="מגמה: 14 ימים אחרונים">
          <TrendChart
            data={series}
            keys={[
              { key: "visitors", label: "ביקורים", color: "#6D28D9" },
              { key: "registrations", label: "הרשמות", color: "#A78BFA" },
              { key: "purchases", label: "רכישות", color: "#111111" },
            ]}
          />
        </Card>
        <Card title="משפך ומקורות (7 ימים)">
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              ["ביקורים", week.visitors, null],
              ["הרשמות", week.registrations, week.conversion.visitToRegister],
              ["תשלום", week.checkouts, week.conversion.registerToCheckout],
              ["רכישות", week.purchases, week.conversion.checkoutToPurchase],
            ].map(([l, v, c]) => (
              <div key={String(l)} className="rounded-xl bg-neutral-50 p-3">
                <p className="text-2xl font-extrabold" dir="ltr">
                  {v}
                </p>
                <p className="text-[11px] font-bold text-neutral-500">{l}</p>
                {c != null && <p className="text-[11px] font-bold text-[#6D28D9]">{String(c)}%</p>}
              </div>
            ))}
          </div>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="text-xs text-neutral-500">
                <th className="py-1 text-start">מקור</th>
                <th>ביקורים</th>
                <th>הרשמות</th>
                <th>רכישות</th>
              </tr>
            </thead>
            <tbody>
              {week.bySource.slice(0, 7).map((s) => (
                <tr key={s.source} className="border-t border-black/5 text-center">
                  <td className="py-1.5 text-start font-semibold" dir="ltr">
                    {s.source}
                  </td>
                  <td>{s.visitors}</td>
                  <td>{s.registrations}</td>
                  <td>{s.purchases}</td>
                </tr>
              ))}
              {week.bySource.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-3 text-center text-xs text-neutral-500">
                    עדיין אין נתוני מקור.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>

      <Card title="פייסבוק: הערוץ הראשי (רץ לבד, בלי אישורים)" className="mb-5">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            ["פורסמו היום", `${fb.today} / 4`],
            ["ב-7 ימים", fb.week],
            ["פוסטים בתור", fb.queue],
            ["קבוצות מטיילים במאגר", fb.groupsRegistered],
            ["חשיפה משוערת (חברי קבוצות)", fb.reach.toLocaleString("en-US")],
          ].map(([l, v]) => (
            <div key={String(l)} className="rounded-2xl bg-[#F5F1FF] p-3 text-center">
              <p className="text-2xl font-extrabold text-[#6D28D9]" dir="ltr">
                {v}
              </p>
              <p className="text-[11px] font-bold text-neutral-600">{l}</p>
            </div>
          ))}
        </div>
        <ul className="mt-3 divide-y divide-black/5 text-sm">
          {fb.posts.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <b>{p.group || "קבוצה"}</b>
                {p.members ? <span className="text-xs text-neutral-500"> · {p.members.toLocaleString("en-US")} חברים</span> : null}
                <span className="block truncate text-xs text-neutral-600" dir="auto">
                  {p.title}
                </span>
              </span>
              <span className="shrink-0 text-end text-xs">
                <StatusBadge status={p.status} />
                {p.url && (
                  <a href={p.url} target="_blank" rel="noreferrer" className="mt-1 block font-bold text-[#6D28D9]">
                    לפוסט ↗
                  </a>
                )}
              </span>
            </li>
          ))}
          {fb.posts.length === 0 && <li className="py-2 text-neutral-500">עדיין לא פורסם בפייסבוק.</li>}
        </ul>
      </Card>

      <Card title="תוצרים אחרונים (תמונות, סרטונים, הודעות, קישורים)" className="mb-5">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {showcase.map((s) => (
            <div key={s.id} className="flex flex-col gap-1.5">
              <Tile t={s.thumb} />
              <p className="line-clamp-2 text-xs font-bold" dir="auto">
                {s.thumb.title || s.kind}
              </p>
              <p className="flex items-center justify-between text-[11px] text-neutral-500">
                <span dir="ltr">{s.channel}</span>
                <span>{ago(s.at)}</span>
              </p>
              {s.url && (
                <a href={s.url} target="_blank" rel="noreferrer" className="text-[11px] font-bold text-[#6D28D9]">
                  פתיחת הפוסט ↗
                </a>
              )}
            </div>
          ))}
          {showcase.length === 0 && <p className="text-sm text-neutral-500">עדיין אין תוצרים.</p>}
        </div>
        <a href="/admin/command-center/deliverables" className="mt-3 inline-block text-sm font-bold text-[#6D28D9]">
          לכל התוצרים ←
        </a>
      </Card>

      <Card title="שמירה על עלות 0" className="mb-5">
        <ul className="grid gap-2 text-sm md:grid-cols-2">
          <li>🧠 <b>מודל ה-AI של הסוכנים:</b> Cloudflare Workers AI בחשבון החינמי. בחשבון חינמי אי אפשר לחייב: אחרי המכסה היומית הקריאה פשוט נכשלת. קריאות היום: {llmToday}/{LLM_DAILY_BUDGET}, סה״כ טוקנים: {totals.tokens.toLocaleString("en-US")}.</li>
          <li>⏱️ <b>תזמון:</b> Cloudflare Worker חינמי (96 הפעלות ביום, המכסה החינמית היא 100,000).</li>
          <li>🗄️ <b>מסד נתונים:</b> אותו מסד קיים. ניקוי שבועי של לוגים גולמיים ישנים כדי לא לחרוג מהמסלול החינמי.</li>
          <li>🌐 <b>מקורות מידע:</b> דפים ציבוריים, ויקיפדיה והשלמות חיפוש של גוגל, בלי מפתחות ובלי תשלום.</li>
          <li>📣 <b>פרסום:</b> דרך Chrome שלך בחשבונות הקיימים. אין שירות פרסום בתשלום.</li>
          <li>🚫 <b>לא בשימוש בשום מקום בסוכנים:</b> מפתח Gemini, Google Maps, Stripe, כלי SEO בתשלום, פרסום ממומן.</li>
        </ul>
      </Card>

      <Card title="כמה עבודה נעשתה עד עכשיו" className="mb-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {counters.map(([l, v]) => (
            <Stat key={l} label={l} value={typeof v === "number" ? v.toLocaleString("en-US") : v} />
          ))}
        </div>
      </Card>

      <Card title="הצוות: מה כל סוכן עושה וכמה עשה" className="mb-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {AGENTS.map((a) => {
            const d = defMap.get(a.key);
            const s = stats[a.key];
            const cur = running.find((t) => t.agentKey === a.key);
            const rv = reviewMap.get(a.key);
            return (
              <Link key={a.key} href={`/admin/command-center/agents/${a.key}`} className="rounded-2xl border border-black/10 p-4 transition hover:border-[#6D28D9] hover:shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold">{a.name}</p>
                  <StatusBadge status={d?.status ?? "active"} />
                </div>
                <p className="mt-0.5 text-xs text-neutral-500">{a.role}</p>
                <p className="mt-2 rounded-lg bg-neutral-50 px-2 py-1.5 text-xs">
                  <b>{cur ? "עובד עכשיו: " : "ממתין: "}</b>
                  {cur?.title ?? "המשימה הבאה בתור"}
                </p>
                <div className="mt-2 rounded-lg border border-[#6D28D9]/20 bg-[#F5F1FF] px-2 py-1.5 text-xs">
                  <p className="font-extrabold text-[#6D28D9]">לאחרונה ({latest[a.key]?.last ? ago(latest[a.key]!.last!.at) : "-"})</p>
                  <p className="line-clamp-2 text-neutral-800" dir="auto">
                    {heSummary(latest[a.key]?.last?.title) || "עדיין לא ביצע פעולה"}
                  </p>
                </div>
                {latest[a.key]?.thumbs.length ? (
                  <div className="mt-2 flex gap-1.5">
                    {latest[a.key]!.thumbs.map((t, i) => (
                      <Tile key={i} t={t} size="sm" />
                    ))}
                  </div>
                ) : null}
                <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                  {[
                    ["הושלמו", s.done],
                    ["פתוחות", s.open],
                    ["הוכנו", s.outputs],
                    ["פורסמו", s.published],
                  ].map(([l, v]) => (
                    <div key={String(l)}>
                      <p className="text-lg font-extrabold" dir="ltr">
                        {v}
                      </p>
                      <p className="text-[10px] font-bold text-neutral-500">{l}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <MiniBars data={s.perDay} />
                  <p className="text-center text-[10px] text-neutral-400">משימות שהושלמו ב-7 ימים</p>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] text-neutral-500">
                  <span>
                    {s.llmCalls} קריאות AI · {s.memories} תובנות · {s.experiments} ניסויים
                  </span>
                  <span>פעיל {ago(s.lastActive)}</span>
                </div>
                <div className="mt-2 flex items-center gap-2 text-xs">
                  <span className="font-bold">ציון שבועי:</span>
                  {rv ? (
                    <>
                      <span className="font-extrabold" dir="ltr">
                        {rv.score ?? "n/a"}
                      </span>
                      <StatusBadge status={rv.status} />
                    </>
                  ) : (
                    <span className="text-neutral-500">טרם נערכה</span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        <Card title="פעילות בזמן אמת">
          <LiveFeed initial={initialFeed} />
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="חסמים שדורשים אותך">
            <ul className="space-y-3 text-sm">
              {blocked.map((t) => (
                <li key={t.id} className="rounded-xl bg-amber-50 p-3">
                  <p className="font-bold">
                    {t.agentKey} · {t.title}
                  </p>
                  <p className="mt-1 text-xs text-neutral-600">{t.failureReason}</p>
                </li>
              ))}
              {blocked.length === 0 && <li className="text-neutral-500">אין חסמים פתוחים.</li>}
            </ul>
          </Card>
          <Card title="המשימה">
            <p className="text-sm text-neutral-700">
              המערכת ממשיכה לעבוד ברקע בלי הפסקה עד שכל יעדי המכירות מושגים: 10 בשבוע הראשון, 30 בחודש הראשון, 100 בחודש השני ו-500 בחודש השלישי. כל שבוע הסוכנים עושים סיכום עצמי, משפרים את כללי העבודה שלהם ובודקים את המתחרים.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
