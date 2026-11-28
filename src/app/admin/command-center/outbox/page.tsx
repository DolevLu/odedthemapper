import { prisma } from "@/lib/prisma";
import { Card, StatusBadge, SubNav, ago, requireOwner } from "../ui";
import { setOutboxStatus } from "../actions";

export const dynamic = "force-dynamic";

function pretty(content: string): { head: string; lines: [string, string][] } {
  try {
    const j = JSON.parse(content) as Record<string, unknown>;
    const lines = Object.entries(j).map(([k, v]) => [k, Array.isArray(v) ? v.join(" ") : typeof v === "object" ? JSON.stringify(v) : String(v)] as [string, string]);
    return { head: "", lines };
  } catch {
    return { head: content, lines: [] };
  }
}

export default async function OutboxPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireOwner();
  const { status } = await searchParams;
  const items = await prisma.agentOutbox.findMany({ where: status ? { status } : {}, orderBy: { createdAt: "desc" }, take: 60 });
  return (
    <div className="mx-auto max-w-5xl" dir="rtl">
      <h1 className="mb-2 text-3xl font-extrabold">Outbox: תוכן והודעות שהוכנו</h1>
      <p className="mb-4 text-sm text-neutral-500">
        הסוכנים מכינים כאן פוסטים, תסריטים והודעות. <b>טיוטה אינה פרסום.</b> פרסום אוטומטי דורש חיבור לפלטפורמה (מפתחות API שלך). אפשר לפרסם ידנית ולסמן כאן &quot;פורסם&quot; עם כתובת הפוסט האמיתית, ואז המעקב מתחיל.
      </p>
      <SubNav />
      <div className="flex flex-col gap-4">
        {items.map((o) => {
          const p = pretty(o.content);
          return (
            <Card key={o.id}>
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                <StatusBadge status={o.status} />
                <span className="font-bold">{o.agentKey}</span>
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 font-bold" dir="ltr">
                  {o.channel} · {o.kind}
                </span>
                <span className="text-neutral-500">{ago(o.createdAt)}</span>
              </div>
              <p className="mb-2 text-lg font-extrabold">{o.title}</p>
              {p.head && <p className="whitespace-pre-wrap text-sm">{p.head}</p>}
              <dl className="space-y-1 text-sm">
                {p.lines.map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <dt className="w-32 shrink-0 text-xs font-bold text-neutral-500" dir="ltr">
                      {k}
                    </dt>
                    <dd className="whitespace-pre-wrap">{v}</dd>
                  </div>
                ))}
              </dl>
              {o.trackingCode && (
                <p className="mt-2 break-all text-xs text-neutral-500" dir="ltr">
                  tracked link: {o.trackingCode}
                </p>
              )}
              {o.externalUrl && (
                <a href={o.externalUrl} target="_blank" rel="noreferrer" className="mt-1 block text-xs font-bold text-[#6D28D9]" dir="ltr">
                  {o.externalUrl}
                </a>
              )}
              {o.status === "draft" && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <form action={async () => { "use server"; await setOutboxStatus(o.id, "approved"); }}>
                    <button className="rounded-full border border-black/15 px-3 py-1 text-xs font-bold hover:border-[#6D28D9]">אישרתי</button>
                  </form>
                  <form action={async () => { "use server"; await setOutboxStatus(o.id, "rejected"); }}>
                    <button className="rounded-full border border-black/15 px-3 py-1 text-xs font-bold hover:border-red-500">דחיתי</button>
                  </form>
                  <form
                    action={async (fd: FormData) => {
                      "use server";
                      await setOutboxStatus(o.id, "published", String(fd.get("url") ?? ""));
                    }}
                    className="flex items-center gap-2"
                  >
                    <input name="url" placeholder="כתובת הפוסט שפורסם" className="rounded-full border border-black/15 px-3 py-1 text-xs" dir="ltr" />
                    <button className="rounded-full bg-[#6D28D9] px-3 py-1 text-xs font-bold text-white">פורסם</button>
                  </form>
                </div>
              )}
            </Card>
          );
        })}
        {items.length === 0 && <p className="text-sm text-neutral-500">עדיין לא הוכן תוכן.</p>}
      </div>
    </div>
  );
}
