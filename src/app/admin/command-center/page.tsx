import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { AGENTS } from "@/lib/agents/registry";
import { getFunnel, getGoalProgress } from "@/lib/agents/metrics";
import { llmCallsToday, LLM_DAILY_BUDGET } from "@/lib/agents/core";
import { Card, KindBadge, Stat, StatusBadge, SubNav, ago, requireOwner, PURPLE } from "./ui";
import { RunNowButton } from "./RunNowButton";

export const dynamic = "force-dynamic";

const ils = (c: number) => `₪${(c / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

export default async function CommandCenterPage() {
  await requireOwner();
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 86400000);
  const weekAgo = new Date(now.getTime() - 7 * 86400000);
  const monthAgo = new Date(now.getTime() - 30 * 86400000);
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  const [today, week, month, goals, defs, openTasks, inProgress, lastDone, reviews, events, blocked, llmToday, lastRun, outboxDrafts] = await Promise.all([
    getFunnel(startOfDay, now),
    getFunnel(weekAgo, now),
    getFunnel(monthAgo, now),
    getGoalProgress(now),
    prisma.agentDef.findMany(),
    prisma.agentTask.groupBy({ by: ["agentKey"], where: { status: "open" }, _count: { _all: true } }),
    prisma.agentTask.findMany({ where: { status: "in_progress" }, select: { agentKey: true, title: true } }),
    prisma.agentTask.findMany({ where: { status: "done" }, orderBy: { finishedAt: "desc" }, take: 60, select: { agentKey: true, title: true, finishedAt: true } }),
    prisma.agentReview.findMany({ orderBy: { weekStart: "desc" }, take: 30 }),
    prisma.agentEvent.findMany({ orderBy: { createdAt: "desc" }, take: 40 }),
    prisma.agentTask.findMany({ where: { status: "blocked" }, orderBy: { finishedAt: "desc" }, take: 8 }),
    llmCallsToday(),
    prisma.agentRun.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.agentOutbox.count({ where: { status: "draft" } }),
  ]);
  void dayAgo;
  const defMap = new Map(defs.map((d) => [d.key, d]));
  const openMap = new Map(openTasks.map((o) => [o.agentKey, o._count._all]));
  const reviewMap = new Map<string, (typeof reviews)[number]>();
  for (const r of reviews) if (!reviewMap.has(r.agentKey)) reviewMap.set(r.agentKey, r);
  const alive = lastRun && now.getTime() - lastRun.createdAt.getTime() < 40 * 60 * 1000;

  return (
    <div className="mx-auto max-w-6xl" dir="rtl">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Travi Command Center</h1>
        <div className="flex items-center gap-3 text-sm">
          <span className={`rounded-full px-3 py-1 font-bold ${alive ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
            {alive ? "המערכת פעילה" : "אין פעילות בזמן האחרון"} · ריצה אחרונה {ago(lastRun?.createdAt)}
          </span>
          <RunNowButton />
        </div>
      </div>
      <p className="mb-6 text-sm text-neutral-500">
        כל אירוע ביומן משקף פעולה אמיתית או מסומן במפורש כהצעה / חסימה. קריאות ל-AI היום: {llmToday}/{LLM_DAILY_BUDGET} (תקרה קשיחה). טיוטות שממתינות בפרסום: {outboxDrafts}.
      </p>
      <SubNav />

      <div className="mb-6 grid gap-4 md:grid-cols-4">
        <Stat label="מכירות היום" value={String(today.purchases)} sub={ils(today.revenueCents)} />
        <Stat label="מכירות 7 ימים" value={String(week.purchases)} sub={ils(week.revenueCents)} />
        <Stat label="מכירות 30 ימים" value={String(month.purchases)} sub={ils(month.revenueCents)} />
        <Stat label="המרה מביקור לרכישה (7 ימים)" value={week.conversion.visitToPurchase == null ? "אין נתונים" : `${week.conversion.visitToPurchase}%`} sub={week.trackingStartedAt ? `המעקב פועל מאז ${new Date(week.trackingStartedAt).toLocaleDateString("he-IL")}` : "עדיין לא נאספו ביקורים"} />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card title="יעדי מכירות">
          <div className="flex flex-col gap-3">
            {goals.map((g) => (
              <div key={g.key}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-bold">
                    {g.label} {g.state === "upcoming" && <span className="text-xs font-normal text-neutral-500">(טרם התחיל)</span>}
                  </span>
                  <span dir="ltr">
                    {g.sales} / {g.target}
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-neutral-100">
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, (g.sales / g.target) * 100)}%`, background: PURPLE }} />
                </div>
                {g.state === "active" && (
                  <p className="mt-1 text-xs text-neutral-500">
                    נותרו {g.daysLeft} ימים · קצב נדרש {g.neededPerWeek}/שבוע · {g.onTrack ? "בקצב" : "מתחת לקצב"}
                  </p>
                )}
              </div>
            ))}
          </div>
        </Card>

        <Card title="משפך (7 ימים)">
          <div className="grid grid-cols-5 gap-2 text-center">
            {[
              ["ביקורים", week.visitors],
              ["הרשמות", week.registrations],
              ["התחילו תשלום", week.checkouts],
              ["רכישות", week.purchases],
              ["הכנסה", ils(week.revenueCents)],
            ].map(([l, v]) => (
              <div key={String(l)} className="rounded-xl bg-neutral-50 p-3">
                <p className="text-xl font-extrabold" dir="ltr">
                  {v}
                </p>
                <p className="text-[11px] font-bold text-neutral-500">{l}</p>
              </div>
            ))}
          </div>
          <table className="mt-4 w-full text-sm">
            <thead>
              <tr className="text-xs text-neutral-500">
                <th className="py-1 text-start">מקור</th>
                <th>ביקורים</th>
                <th>הרשמות</th>
                <th>רכישות</th>
              </tr>
            </thead>
            <tbody>
              {week.bySource.slice(0, 8).map((s) => (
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
                    עדיין אין נתוני מקור. הביקורים מתחילים להיספר מהרגע שהדף החדש עלה לאוויר.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>

      <Card title="הצוות" className="mb-6">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {AGENTS.map((a) => {
            const d = defMap.get(a.key);
            const cur = inProgress.find((t) => t.agentKey === a.key);
            const last = lastDone.find((t) => t.agentKey === a.key);
            const rv = reviewMap.get(a.key);
            return (
              <Link key={a.key} href={`/admin/command-center/agents/${a.key}`} className="rounded-2xl border border-black/10 p-4 transition hover:border-[#6D28D9]">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold">{a.name}</p>
                  <StatusBadge status={d?.status ?? "active"} />
                </div>
                <p className="mt-1 text-xs text-neutral-500">{a.role}</p>
                <dl className="mt-3 space-y-1 text-xs">
                  <div>
                    <dt className="inline font-bold">עכשיו: </dt>
                    <dd className="inline">{cur?.title ?? "ממתין למשימה הבאה"}</dd>
                  </div>
                  <div>
                    <dt className="inline font-bold">אחרונה שהושלמה: </dt>
                    <dd className="inline">{last ? `${last.title} (${ago(last.finishedAt)})` : "-"}</dd>
                  </div>
                  <div>
                    <dt className="inline font-bold">משימות פתוחות: </dt>
                    <dd className="inline">{openMap.get(a.key) ?? 0}</dd>
                  </div>
                </dl>
                <div className="mt-3 flex items-center gap-2 text-xs">
                  <span className="font-bold">ציון שבועי:</span>
                  {rv ? (
                    <>
                      <span className="font-extrabold" dir="ltr">
                        {rv.score ?? "n/a"}
                      </span>
                      <StatusBadge status={rv.status} />
                    </>
                  ) : (
                    <span className="text-neutral-500">עדיין לא נערכה הערכה</span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card title="פעילות בזמן אמת">
          <ul className="divide-y divide-black/5">
            {events.map((e) => (
              <li key={e.id} className="flex gap-3 py-2.5 text-sm">
                <div className="w-28 shrink-0">
                  <KindBadge kind={e.kind} />
                  <p className="mt-1 text-[11px] text-neutral-500">{ago(e.createdAt)}</p>
                </div>
                <div className="min-w-0">
                  <p className="font-semibold">
                    <span className="text-neutral-500">{e.agentKey} · </span>
                    {e.title}
                  </p>
                  {e.detail && <p className="mt-0.5 line-clamp-2 text-xs text-neutral-500">{e.detail}</p>}
                </div>
              </li>
            ))}
            {events.length === 0 && <li className="py-4 text-sm text-neutral-500">עדיין אין פעילות. הריצה הראשונה תתחיל בקרוב.</li>}
          </ul>
        </Card>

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
      </div>
    </div>
  );
}
