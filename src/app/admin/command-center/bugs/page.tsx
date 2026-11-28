import { prisma } from "@/lib/prisma";
import { Card, StatusBadge, SubNav, ago, requireOwner } from "../ui";

export const dynamic = "force-dynamic";

export default async function BugsPage() {
  await requireOwner();
  const bugs = await prisma.bugReport.findMany({ orderBy: [{ status: "asc" }, { lastSeenAt: "desc" }], take: 100 });
  return (
    <div className="mx-auto max-w-5xl" dir="rtl">
      <h1 className="mb-4 text-3xl font-extrabold">באגים (QA)</h1>
      <SubNav />
      <div className="flex flex-col gap-3">
        {bugs.map((b) => (
          <Card key={b.id}>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <StatusBadge status={b.status} />
              <span className="rounded-full bg-neutral-100 px-2 py-0.5 font-bold">{b.severity}</span>
              <span className="text-neutral-500">
                {b.area} · {b.occurrences} פעמים · נראה לאחרונה {ago(b.lastSeenAt)}
              </span>
            </div>
            <p className="mt-2 font-extrabold">{b.title}</p>
            <dl className="mt-2 grid gap-1 text-sm md:grid-cols-[110px_1fr]">
              <dt className="font-bold text-neutral-500">צעדים</dt>
              <dd>{b.steps}</dd>
              <dt className="font-bold text-neutral-500">צפוי</dt>
              <dd>{b.expected}</dd>
              <dt className="font-bold text-neutral-500">בפועל</dt>
              <dd>{b.actual}</dd>
              <dt className="font-bold text-neutral-500">סביבה</dt>
              <dd>{b.environment}</dd>
            </dl>
          </Card>
        ))}
        {bugs.length === 0 && <p className="text-sm text-neutral-500">אין באגים פתוחים. כל הבדיקות האוטומטיות עוברות.</p>}
      </div>
    </div>
  );
}
