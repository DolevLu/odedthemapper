import { prisma } from "@/lib/prisma";
import { AGENTS } from "@/lib/agents/registry";
import { Card, StatusBadge, SubNav, ago, requireOwner } from "../ui";

export const dynamic = "force-dynamic";

const TABS: [string, string][] = [
  ["all", "הכל"],
  ["posts", "פוסטים"],
  ["media", "סרטונים ותמונות"],
  ["outreach", "הודעות למשפיענים"],
  ["docs", "מסמכים ודוחות"],
  ["leads", "שותפים ולידים"],
  ["done", "מה שבוצע"],
];

const POST_KINDS = ["post", "reel_script", "carousel", "image_post", "reply"];

const STATUS_LABEL: Record<string, string> = {
  draft: "הוכן, עדיין לא פורסם",
  approved: "נשלח, ממתין (אישור קבוצה / בדיקת פלטפורמה) או בתהליך",
  published: "פורסם בפועל",
  rejected: "נדחה",
};

function parse(c: string): Record<string, unknown> {
  try {
    return JSON.parse(c) as Record<string, unknown>;
  } catch {
    return { text: c };
  }
}
const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : JSON.stringify(v));
const agentName = (k: string) => AGENTS.find((a) => a.key === k)?.name ?? k;

function Media({ c }: { c: Record<string, unknown> }) {
  const url = s(c.mediaUrl);
  if (!url) return null;
  return /\.(mp4|mov|webm)$/i.test(url) ? (
    <video src={url} controls className="mt-2 max-h-72 rounded-xl border border-black/10" />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="mt-2 max-h-72 rounded-xl border border-black/10" />
  );
}

export default async function DeliverablesPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await requireOwner();
  const { type = "all" } = await searchParams;
  const [outbox, leads, doneEvents, reports, counts] = await Promise.all([
    prisma.agentOutbox.findMany({ orderBy: { createdAt: "desc" }, take: 150 }),
    prisma.partnerLead.findMany({ orderBy: { updatedAt: "desc" }, take: 100 }),
    prisma.agentEvent.findMany({ where: { kind: "done" }, orderBy: { createdAt: "desc" }, take: 80 }),
    prisma.agentMemory.findMany({ where: { topic: { startsWith: "weekly_report" } }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.agentOutbox.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const posts = outbox.filter((o) => POST_KINDS.includes(o.kind));
  const media = outbox.filter((o) => !!s(parse(o.content).mediaUrl));
  const outreach = outbox.filter((o) => o.kind === "outreach");
  const docs = outbox.filter((o) => o.kind === "document" || o.kind === "article");
  const cMap = new Map(counts.map((c) => [c.status, c._count._all]));
  const show = (t: string) => type === "all" || type === t;

  const card = (o: (typeof outbox)[number]) => {
    const c = parse(o.content);
    return (
      <Card key={o.id}>
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
          <StatusBadge status={o.status} />
          <span className="font-bold">{agentName(o.agentKey)}</span>
          <span className="rounded-full bg-neutral-100 px-2 py-0.5 font-bold" dir="ltr">
            {o.channel} · {o.kind}
          </span>
          <span className="text-neutral-500">{ago(o.createdAt)}</span>
        </div>
        <p className="text-lg font-extrabold">{o.title}</p>
        <p className="text-xs text-neutral-500">{STATUS_LABEL[o.status] ?? o.status}</p>
        <Media c={c} />
        {Array.isArray(c.slides) && (
          <div className="mt-2 flex gap-2 overflow-x-auto">
            {(c.slides as string[]).map((u) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={u} src={u} alt="" className="h-40 rounded-lg border border-black/10" />
            ))}
          </div>
        )}
        {s(c.caption || c.body || c.message || c.text) && <p className="mt-2 whitespace-pre-wrap text-sm text-neutral-700">{s(c.caption || c.body || c.message || c.text)}</p>}
        {s(c.note) && <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-900">{s(c.note)}</p>}
        {s(c.group) && <p className="mt-1 text-xs text-neutral-500">קבוצה: {s(c.group)}</p>}
        {s(c.markdown) && (
          <details className="mt-2">
            <summary className="cursor-pointer text-sm font-bold text-[#6D28D9]">פתיחת המסמך</summary>
            <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-neutral-50 p-3 text-xs" dir="ltr">
              {s(c.markdown)}
            </pre>
          </details>
        )}
        {o.externalUrl && (
          <a href={o.externalUrl} target="_blank" rel="noreferrer" className="mt-2 block break-all text-xs font-bold text-[#6D28D9]" dir="ltr">
            {o.externalUrl}
          </a>
        )}
        {o.trackingCode && (
          <p className="mt-1 break-all text-[11px] text-neutral-400" dir="ltr">
            tracked: {o.trackingCode}
          </p>
        )}
      </Card>
    );
  };

  return (
    <div className="mx-auto max-w-5xl" dir="rtl">
      <h1 className="mb-1 text-3xl font-extrabold">תוצרים: כל מה שהוכן ובוצע</h1>
      <p className="mb-4 text-sm text-neutral-500">
        כל פוסט, סרטון, תמונה, הודעה למשפיען ומסמך שהסוכנים הכינו, עם הסטטוס האמיתי שלו. מוכן ≠ פורסם: רק פריט עם כתובת אמיתית נחשב מפורסם. בסך הכל: {outbox.length} פריטים · {cMap.get("published") ?? 0} פורסמו · {cMap.get("approved") ?? 0} נשלחו וממתינים · {cMap.get("draft") ?? 0} טיוטות.
      </p>
      <SubNav />
      <div className="mb-5 flex flex-wrap gap-2 text-sm font-bold">
        {TABS.map(([k, l]) => (
          <a key={k} href={`/admin/command-center/deliverables?type=${k}`} className={`rounded-full border px-3 py-1 ${type === k ? "border-[#6D28D9] text-[#6D28D9]" : "border-black/10 bg-white"}`}>
            {l}
          </a>
        ))}
      </div>

      {show("posts") && (
        <section className="mb-8">
          <h2 className="mb-3 text-xl font-extrabold">פוסטים ({posts.length})</h2>
          <div className="flex flex-col gap-3">{posts.map(card)}</div>
          {posts.length === 0 && <p className="text-sm text-neutral-500">אין פוסטים עדיין.</p>}
        </section>
      )}

      {show("media") && (
        <section className="mb-8">
          <h2 className="mb-3 text-xl font-extrabold">סרטונים ותמונות ({media.length})</h2>
          <div className="flex flex-col gap-3">{media.map(card)}</div>
          {media.length === 0 && <p className="text-sm text-neutral-500">אין מדיה עדיין.</p>}
        </section>
      )}

      {show("outreach") && (
        <section className="mb-8">
          <h2 className="mb-3 text-xl font-extrabold">הודעות למשפיענים ושותפים ({outreach.length})</h2>
          <div className="flex flex-col gap-3">{outreach.map(card)}</div>
          {outreach.length === 0 && <p className="text-sm text-neutral-500">עדיין לא הוכנו ולא נשלחו הודעות: אין לידים אמיתיים בטבלה. עבודת המחקר המתוזמנת (ראשון עד חמישי ב-14:00) מוסיפה אותם.</p>}
        </section>
      )}

      {show("docs") && (
        <section className="mb-8">
          <h2 className="mb-3 text-xl font-extrabold">מסמכים, מדריכים ודוחות</h2>
          <div className="flex flex-col gap-3">
            {docs.map(card)}
            {reports.map((m) => {
              const r = parse(m.content) as { week?: string; narrative?: string; funnel?: { purchases: number; visitors: number } };
              return (
                <Card key={m.id} title={`דוח הנהלה שבועי ${r.week ?? ""}`}>
                  <p className="text-xs text-neutral-500">{ago(m.createdAt)}</p>
                  {r.funnel && <p className="text-sm">ביקורים {r.funnel.visitors} · רכישות {r.funnel.purchases}</p>}
                  {r.narrative && <p className="mt-1 whitespace-pre-wrap text-sm text-neutral-700" dir="ltr">{r.narrative}</p>}
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {show("leads") && (
        <section className="mb-8">
          <h2 className="mb-3 text-xl font-extrabold">שותפים ולידים אמיתיים ({leads.length})</h2>
          <Card>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-neutral-500">
                  <th className="p-2 text-start">שם</th>
                  <th>ערוץ</th>
                  <th>סטטוס</th>
                  <th>קישור מעקב</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.id} className="border-t border-black/5 text-center">
                    <td className="p-2 text-start font-semibold">
                      {l.name}
                      <p className="text-xs font-normal text-neutral-500" dir="ltr">
                        {l.url ?? l.handle}
                      </p>
                    </td>
                    <td dir="ltr">{l.channel}</td>
                    <td>
                      <StatusBadge status={l.status} />
                    </td>
                    <td className="text-xs" dir="ltr">
                      {l.trackingCode ? `?ref=${l.trackingCode}` : "-"}
                    </td>
                  </tr>
                ))}
                {leads.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-4 text-neutral-500">
                      אין לידים עדיין.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Card>
        </section>
      )}

      {show("done") && (
        <section className="mb-8">
          <h2 className="mb-3 text-xl font-extrabold">מה שבוצע ואומת ({doneEvents.length} אחרונים)</h2>
          <Card>
            <ul className="divide-y divide-black/5 text-sm">
              {doneEvents.map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-3 py-2">
                  <span>
                    <b className="text-neutral-500">{agentName(e.agentKey)} · </b>
                    {e.title}
                    {e.detail && e.detail.startsWith("http") && (
                      <a href={e.detail} target="_blank" rel="noreferrer" className="ms-2 text-xs font-bold text-[#6D28D9]" dir="ltr">
                        קישור
                      </a>
                    )}
                  </span>
                  <span className="shrink-0 text-xs text-neutral-500">{ago(e.createdAt)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  );
}
