import { prisma } from "@/lib/prisma";
import { Card, StatusBadge, SubNav, ago, requireOwner } from "../ui";

export const dynamic = "force-dynamic";

const COLUMNS: [string, string][] = [
  ["found", "אותרו"],
  ["vetted", "נבדקו"],
  ["contacted", "נוצר קשר"],
  ["replied", "ענו"],
  ["negotiating", "במשא ומתן"],
  ["closed", "נסגר"],
  ["published", "פורסם"],
  ["measured", "נמדדו תוצאות"],
];

export default async function PipelinePage() {
  await requireOwner();
  const [leads, outreach, partnerSales] = await Promise.all([
    prisma.partnerLead.findMany({ orderBy: { updatedAt: "desc" }, take: 200 }),
    prisma.agentOutbox.findMany({ where: { kind: "outreach" }, orderBy: { createdAt: "desc" }, take: 12 }),
    prisma.subscription.count({ where: { status: "active", attrSource: { startsWith: "partner:" } } }),
  ]);
  return (
    <div className="mx-auto max-w-7xl" dir="rtl">
      <h1 className="mb-1 text-3xl font-extrabold">שותפים והסכמים</h1>
      <p className="mb-4 text-sm text-neutral-500">ליד נכנס לכאן רק עם כתובת או שם משתמש אמיתיים. כל שותף מקבל קישור מעקב, ורכישות משויכות אליו אוטומטית. מכירות דרך שותפים עד כה: <b>{partnerSales}</b>.</p>
      <SubNav />
      <div className="mb-6 flex gap-3 overflow-x-auto pb-2">
        {COLUMNS.map(([key, label]) => {
          const col = leads.filter((l) => l.status === key);
          return (
            <div key={key} className="w-60 shrink-0 rounded-2xl border border-black/10 bg-white p-3">
              <p className="mb-2 flex items-center justify-between text-sm font-extrabold">
                {label}
                <span className="rounded-full bg-[#F5F1FF] px-2 text-xs text-[#6D28D9]">{col.length}</span>
              </p>
              <div className="flex flex-col gap-2">
                {col.map((l) => (
                  <div key={l.id} className="rounded-xl bg-neutral-50 p-2.5 text-xs">
                    <p className="font-bold">{l.name}</p>
                    <p className="text-neutral-500" dir="ltr">
                      {l.channel} {l.handle ? `@${l.handle.replace(/^@/, "")}` : ""}
                    </p>
                    {l.audience && <p className="mt-1 line-clamp-2 text-neutral-600">{l.audience}</p>}
                    {l.trackingCode && (
                      <p className="mt-1 text-[10px] text-neutral-400" dir="ltr">
                        ref={l.trackingCode}
                      </p>
                    )}
                  </div>
                ))}
                {col.length === 0 && <p className="text-xs text-neutral-400">ריק</p>}
              </div>
            </div>
          );
        })}
      </div>
      <Card title="הודעות פנייה אחרונות">
        <ul className="divide-y divide-black/5 text-sm">
          {outreach.map((o) => (
            <li key={o.id} className="flex items-start justify-between gap-3 py-2.5">
              <div>
                <p className="font-semibold">{o.title}</p>
                <p className="line-clamp-2 text-xs text-neutral-500">{(JSON.parse(o.content) as { message?: string }).message}</p>
              </div>
              <div className="text-end">
                <StatusBadge status={o.status} />
                <p className="mt-1 text-[11px] text-neutral-500">{ago(o.createdAt)}</p>
              </div>
            </li>
          ))}
          {outreach.length === 0 && <li className="py-3 text-neutral-500">עדיין לא הוכנו הודעות פנייה: אין לידים אמיתיים בטבלה. עבודת המחקר בדפדפן מוסיפה אותם.</li>}
        </ul>
      </Card>
    </div>
  );
}
