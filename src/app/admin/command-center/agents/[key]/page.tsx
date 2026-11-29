import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAgent } from "@/lib/agents/registry";
import { Card, KindBadge, StatusBadge, SubNav, ago, requireOwner } from "../../ui";
import { setAgentStatus } from "../../actions";
import { thumbOf } from "@/lib/agents/latest";
import { heSummary } from "@/lib/agents/heSummary";
import { Bubble, LinkChip, SectionTitle, Tile } from "../../visuals";

export const dynamic = "force-dynamic";

const parse = <T,>(s: string | null | undefined, d: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : d;
  } catch {
    return d;
  }
};

export default async function AgentProfile({ params }: { params: Promise<{ key: string }> }) {
  await requireOwner();
  const { key } = await params;
  const def = getAgent(key);
  if (!def) notFound();
  const [row, tasks, reviews, experiments, memories, events, outbox, runs] = await Promise.all([
    prisma.agentDef.findUnique({ where: { key } }),
    prisma.agentTask.findMany({ where: { agentKey: key }, orderBy: { createdAt: "desc" }, take: 25 }),
    prisma.agentReview.findMany({ where: { agentKey: key }, orderBy: { weekStart: "desc" }, take: 8 }),
    prisma.agentExperiment.findMany({ where: { agentKey: key }, orderBy: { startedAt: "desc" }, take: 10 }),
    prisma.agentMemory.findMany({ where: { scope: key }, orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.agentEvent.findMany({ where: { agentKey: key }, orderBy: { createdAt: "desc" }, take: 25 }),
    prisma.agentOutbox.count({ where: { agentKey: key } }),
    prisma.agentRun.aggregate({ where: { agentKey: key }, _sum: { llmCalls: true, tokensIn: true, tokensOut: true }, _count: { _all: true } }),
  ]);
  const status = row?.status ?? "active";
  const [outAll, intelItems, doneEvents, lastEvent, lastDoneTask] = await Promise.all([
    prisma.agentOutbox.findMany({ where: { agentKey: key }, orderBy: { createdAt: "desc" }, take: 60 }),
    prisma.intelItem.findMany({ where: { agentKey: key }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.agentEvent.findMany({ where: { agentKey: key, kind: "done" }, orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.agentEvent.findFirst({ where: { agentKey: key, kind: { in: ["done", "observation", "decision", "proposal", "blocked"] } }, orderBy: { createdAt: "desc" } }),
    prisma.agentTask.findFirst({ where: { agentKey: key, status: "done" }, orderBy: { finishedAt: "desc" } }),
  ]);
  const media = outAll.map((o) => ({ o, t: thumbOf(o) })).filter((x) => x.t.type === "image" || x.t.type === "video");
  const messages = outAll.filter((o) => ["outreach", "reply", "post", "reel_script", "carousel"].includes(o.kind) && o.kind !== "document").slice(0, 6);
  const links = outAll.filter((o) => o.externalUrl);
  const perms = def.permissions;
  return (
    <div className="mx-auto max-w-5xl" dir="rtl">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">{def.name}</h1>
        <div className="flex items-center gap-2">
          <StatusBadge status={status} />
          <span className="text-xs text-neutral-500">גרסת הגדרה {row?.version ?? 1}</span>
          {status === "active" ? (
            <>
              <form action={async () => { "use server"; await setAgentStatus(key, "paused"); }}>
                <button className="rounded-full border border-black/15 px-3 py-1 text-xs font-bold">השהיה</button>
              </form>
              <form action={async () => { "use server"; await setAgentStatus(key, "retired", "Retired by owner, history kept"); }}>
                <button className="rounded-full border border-red-300 px-3 py-1 text-xs font-bold text-red-700">פיטורים (ההיסטוריה נשמרת)</button>
              </form>
            </>
          ) : (
            <form action={async () => { "use server"; await setAgentStatus(key, "active"); }}>
              <button className="rounded-full bg-[#6D28D9] px-3 py-1 text-xs font-bold text-white">החזרה לפעילות</button>
            </form>
          )}
        </div>
      </div>
      <p className="mb-4 text-sm text-neutral-500">{def.role}</p>
      <SubNav />

      <div className="mb-4 rounded-2xl border border-[#6D28D9]/25 bg-[#F5F1FF] p-4">
        <p className="text-xs font-extrabold text-[#6D28D9]">מה עשה לאחרונה {lastEvent ? "· " + ago(lastEvent.createdAt) : ""}</p>
        <p className="mt-1 text-lg font-extrabold" dir="auto">
          {heSummary(lastEvent?.title) || "עדיין לא ביצע פעולה"}
        </p>
        {lastDoneTask && <p className="mt-1 text-xs text-neutral-600">משימה אחרונה שהושלמה: {lastDoneTask.title}</p>}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ["🖼️", "תמונות וסרטונים", media.length],
          ["💬", "הודעות ופוסטים", messages.length],
          ["🔗", "קישורים אמיתיים", links.length],
          ["✅", "הצלחות מאומתות", doneEvents.length],
          ["🔬", "מחקרים", intelItems.length],
        ].map(([i, l, n]) => (
          <div key={String(l)} className="rounded-2xl border border-black/10 bg-white p-3 text-center">
            <p className="text-2xl">{i}</p>
            <p className="text-2xl font-extrabold text-[#6D28D9]" dir="ltr">
              {n}
            </p>
            <p className="text-[11px] font-bold text-neutral-500">{l}</p>
          </div>
        ))}
      </div>

      {media.length > 0 && (
        <Card className="mb-4">
          <SectionTitle icon="🖼️" count={media.length}>
            תמונות וסרטונים
          </SectionTitle>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {media.slice(0, 8).map(({ o, t }) => (
              <div key={o.id} className="flex flex-col gap-1">
                <Tile t={t} />
                <p className="line-clamp-1 text-xs font-bold" dir="auto">
                  {o.title}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {messages.length > 0 && (
        <Card className="mb-4">
          <SectionTitle icon="💬" count={messages.length}>
            הודעות ופוסטים שהוכנו
          </SectionTitle>
          <div className="flex flex-col gap-2">
            {messages.map((o) => (
              <Bubble key={o.id} who={`${o.channel} · ${o.title ?? o.kind}`} status={o.status} at={ago(o.createdAt)} text={thumbOf(o).text || o.title || ""} />
            ))}
          </div>
        </Card>
      )}

      {links.length > 0 && (
        <Card className="mb-4">
          <SectionTitle icon="🔗" count={links.length}>
            קישורים לפוסטים שפורסמו
          </SectionTitle>
          <div className="flex flex-wrap gap-2">
            {links.map((o) => (
              <LinkChip key={o.id} url={o.externalUrl!} label={o.externalUrl!.replace(/^https?:\/\//, "")} status={o.status} />
            ))}
          </div>
        </Card>
      )}

      {doneEvents.length > 0 && (
        <Card className="mb-4">
          <SectionTitle icon="✅" count={doneEvents.length}>
            הצלחות שאומתו
          </SectionTitle>
          <ul className="space-y-1.5 text-sm">
            {doneEvents.map((e) => (
              <li key={e.id} className="flex items-start gap-2">
                <span className="text-emerald-600">✓</span>
                <span className="line-clamp-1" dir="auto">
                  {heSummary(e.title)}
                </span>
                <span className="ms-auto shrink-0 text-[11px] text-neutral-400">{ago(e.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {intelItems.length > 0 && (
        <Card className="mb-4">
          <SectionTitle icon="🔬" count={intelItems.length}>
            מחקרים וממצאים
          </SectionTitle>
          <div className="grid gap-2 md:grid-cols-2">
            {intelItems.map((i) => (
              <div key={i.id} className="rounded-xl bg-neutral-50 p-3 text-xs">
                <p className="font-extrabold">
                  {i.subject} <span className="font-normal text-neutral-400">· {i.kind}</span>
                </p>
                <p className="mt-0.5 line-clamp-3 text-neutral-700" dir="auto">
                  {i.finding}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="mb-4 grid gap-4 md:grid-cols-2">
        <Card title="מטרות">
          <ul className="list-disc ps-5 text-sm">{def.goals.map((g) => <li key={g}>{g}</li>)}</ul>
        </Card>
        <Card title="על מה הוא נמדד">
          <p className="text-xs font-bold text-neutral-500">מקצועי</p>
          <ul className="mb-2 list-disc ps-5 text-sm">{def.kpis.professional.map((g) => <li key={g}>{g}</li>)}</ul>
          <p className="text-xs font-bold text-neutral-500">תרומה למכירות</p>
          <ul className="list-disc ps-5 text-sm">{def.kpis.businessContribution.map((g) => <li key={g}>{g}</li>)}</ul>
        </Card>
        <Card title="הרשאות וגבולות">
          <p className="text-xs font-bold text-emerald-700">מותר</p>
          <ul className="mb-2 list-disc ps-5 text-sm">{perms.can.map((g) => <li key={g}>{g}</li>)}</ul>
          <p className="text-xs font-bold text-red-700">אסור</p>
          <ul className="list-disc ps-5 text-sm">{perms.cannot.map((g) => <li key={g}>{g}</li>)}</ul>
        </Card>
        <Card title="שימוש במודל">
          <p className="text-sm">
            {runs._sum.llmCalls ?? 0} קריאות AI · {(runs._sum.tokensIn ?? 0) + (runs._sum.tokensOut ?? 0)} טוקנים · {runs._count._all} ריצות · {outbox} פריטים ב-Outbox
          </p>
          <p className="mt-1 text-xs text-neutral-500">מכסה שבועית: {perms.weeklyLlmCalls} קריאות. עלות כספית: 0 (מכסה חינמית בלבד, תקרה קשיחה).</p>
        </Card>
      </div>

      <Card title="הערכות שבועיות" className="mb-4">
        {reviews.map((r) => (
          <div key={r.id} className="flex items-center gap-3 border-t border-black/5 py-2 text-sm first:border-0">
            <span className="text-xs text-neutral-500">{r.weekStart.toLocaleDateString("he-IL")}</span>
            <b dir="ltr">{r.score ?? "n/a"}</b>
            <StatusBadge status={r.status} />
            <span className="text-xs text-neutral-500">{parse<{ components?: Record<string, { note: string }> }>(r.breakdown, {}).components?.goals?.note}</span>
          </div>
        ))}
        {reviews.length === 0 && <p className="text-sm text-neutral-500">עדיין לא נערכה הערכה.</p>}
      </Card>

      <div className="mb-4 grid gap-4 md:grid-cols-2">
        <Card title="משימות אחרונות">
          <ul className="divide-y divide-black/5 text-sm">
            {tasks.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 py-2">
                <span>{t.title}</span>
                <StatusBadge status={t.status} />
              </li>
            ))}
            {tasks.length === 0 && <li className="text-neutral-500">אין משימות עדיין.</li>}
          </ul>
        </Card>
        <Card title="ניסויים">
          <ul className="space-y-3 text-sm">
            {experiments.map((e) => (
              <li key={e.id}>
                <p className="font-semibold">{e.hypothesis}</p>
                <p className="text-xs text-neutral-500">
                  {e.status} · מדד: {e.successMetric}
                  {e.conclusion ? ` · מסקנה: ${e.conclusion}` : ""}
                </p>
              </li>
            ))}
            {experiments.length === 0 && <li className="text-neutral-500">אין ניסויים עדיין.</li>}
          </ul>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="זיכרון מקצועי (תובנות)">
          <ul className="space-y-2 text-sm">
            {memories.map((m) => (
              <li key={m.id}>
                <p className="font-semibold">{m.topic}</p>
                <p className="line-clamp-3 text-xs text-neutral-500" dir="ltr">{m.content}</p>
              </li>
            ))}
            {memories.length === 0 && <li className="text-neutral-500">אין זיכרון עדיין.</li>}
          </ul>
        </Card>
        <Card title="פעילות">
          <ul className="space-y-2 text-sm">
            {events.map((e) => (
              <li key={e.id} className="flex gap-2">
                <KindBadge kind={e.kind} />
                <span>
                  {e.title} <span className="text-xs text-neutral-500">{ago(e.createdAt)}</span>
                </span>
              </li>
            ))}
            {events.length === 0 && <li className="text-neutral-500">אין פעילות עדיין.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
