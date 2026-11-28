import { prisma } from "@/lib/prisma";
import { Card, StatusBadge, SubNav, ago, requireOwner } from "../ui";
import { retryTask } from "../actions";

export const dynamic = "force-dynamic";
const STATUSES = ["in_progress", "open", "blocked", "failed", "done", "cancelled"];

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ status?: string; agent?: string }> }) {
  await requireOwner();
  const { status, agent } = await searchParams;
  const where = { ...(status && STATUSES.includes(status) ? { status } : {}), ...(agent ? { agentKey: agent } : {}) };
  const [tasks, counts] = await Promise.all([
    prisma.agentTask.findMany({ where, orderBy: [{ createdAt: "desc" }], take: 120 }),
    prisma.agentTask.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const cMap = new Map(counts.map((c) => [c.status, c._count._all]));
  return (
    <div className="mx-auto max-w-6xl" dir="rtl">
      <h1 className="mb-4 text-3xl font-extrabold">משימות</h1>
      <SubNav />
      <div className="mb-4 flex flex-wrap gap-2 text-sm font-bold">
        <a href="/admin/command-center/tasks" className="rounded-full border border-black/10 bg-white px-3 py-1">
          הכל
        </a>
        {STATUSES.map((s) => (
          <a key={s} href={`/admin/command-center/tasks?status=${s}`} className={`rounded-full border px-3 py-1 ${status === s ? "border-[#6D28D9] text-[#6D28D9]" : "border-black/10 bg-white"}`}>
            {s} ({cMap.get(s) ?? 0})
          </a>
        ))}
      </div>
      <Card>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-neutral-500">
              <th className="p-2 text-start">משימה</th>
              <th>אחראי</th>
              <th>סטטוס</th>
              <th>עדיפות</th>
              <th>נוצרה</th>
              <th>תוצאה / סיבה</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {tasks.map((t) => (
              <tr key={t.id} className="border-t border-black/5 align-top">
                <td className="p-2">
                  <p className="font-semibold">{t.title}</p>
                  <p className="text-[11px] text-neutral-500" dir="ltr">
                    {t.kind} · by {t.createdBy}
                  </p>
                </td>
                <td className="text-center">{t.agentKey}</td>
                <td className="text-center">
                  <StatusBadge status={t.status} />
                </td>
                <td className="text-center" dir="ltr">
                  {t.priority}
                </td>
                <td className="text-center text-xs">{ago(t.createdAt)}</td>
                <td className="max-w-xs p-2 text-xs text-neutral-600">{t.failureReason ?? (t.result ? t.result.slice(0, 160) : "")}</td>
                <td>
                  {(t.status === "failed" || t.status === "blocked") && (
                    <form action={async () => { "use server"; await retryTask(t.id); }}>
                      <button className="rounded-full border border-black/15 px-3 py-1 text-xs font-bold hover:border-[#6D28D9]">נסה שוב</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {tasks.length === 0 && <p className="p-4 text-sm text-neutral-500">אין משימות בסינון הזה.</p>}
      </Card>
    </div>
  );
}
