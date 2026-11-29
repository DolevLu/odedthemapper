import { prisma } from "@/lib/prisma";
import { AGENTS } from "@/lib/agents/registry";
import { Card, StatusBadge, SubNav, ago, requireOwner } from "../ui";

export const dynamic = "force-dynamic";

export default async function LearningPage() {
  await requireOwner();
  const [experiments, lessons, playbooks, published] = await Promise.all([
    prisma.agentExperiment.findMany({ orderBy: { startedAt: "desc" }, take: 30 }),
    prisma.agentMemory.findMany({ where: { topic: "weekly_retrospective" }, orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.agentMemory.findMany({ where: { topic: "playbook" }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.agentOutbox.findMany({ where: { status: "published" }, orderBy: { publishedAt: "desc" }, take: 20 }),
  ]);
  const latestPlaybook = new Map<string, (typeof playbooks)[number]>();
  for (const p of playbooks) if (!latestPlaybook.has(p.scope)) latestPlaybook.set(p.scope, p);
  const name = (k: string) => AGENTS.find((a) => a.key === k)?.name ?? k;

  return (
    <div className="mx-auto max-w-6xl" dir="rtl">
      <h1 className="mb-1 text-3xl font-extrabold">למידה, ניסויים ושיפור</h1>
      <p className="mb-4 text-sm text-neutral-500">כל סוכן עושה בכל שבוע סיכום עצמי מתוך המספרים האמיתיים, מעדכן את כללי העבודה שלו ומשתמש בהם בפעם הבאה. ניסוי לא מוכרז כהצלחה לפני שיש מספיק נתונים.</p>
      <SubNav />

      <Card title="כללי העבודה העדכניים של כל סוכן (Playbook)" className="mb-5">
        <div className="grid gap-3 md:grid-cols-2">
          {[...latestPlaybook.values()].map((p) => (
            <div key={p.id} className="rounded-2xl border border-black/10 p-4">
              <p className="font-extrabold">{name(p.scope)}</p>
              <ul className="mt-1 list-disc ps-5 text-sm text-neutral-700">
                {p.content.split("\n").map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              <p className="mt-1 text-[11px] text-neutral-400">עודכן {ago(p.createdAt)}</p>
            </div>
          ))}
          {latestPlaybook.size === 0 && <p className="text-sm text-neutral-500">הסיכום העצמי הראשון ירוץ בשבת בערב.</p>}
        </div>
      </Card>

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <Card title="ניסויים">
          <ul className="space-y-3 text-sm">
            {experiments.map((e) => (
              <li key={e.id} className="rounded-xl bg-neutral-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-neutral-500">{name(e.agentKey)}</span>
                  <StatusBadge status={e.status} />
                </div>
                <p className="mt-1 font-semibold">{e.hypothesis}</p>
                <p className="text-xs text-neutral-500">מדד: {e.successMetric}</p>
                {e.conclusion && <p className="mt-1 text-xs font-semibold">מסקנה: {e.conclusion}</p>}
              </li>
            ))}
            {experiments.length === 0 && <li className="text-neutral-500">אין ניסויים עדיין.</li>}
          </ul>
        </Card>
        <Card title="לקחים שבועיים">
          <ul className="space-y-3 text-sm">
            {lessons.map((m) => {
              let j: { worked?: string[]; did_not_work?: string[]; lessons?: string[] } = {};
              try {
                j = JSON.parse(m.content);
              } catch {}
              return (
                <li key={m.id} className="rounded-xl bg-neutral-50 p-3">
                  <p className="text-xs font-bold text-neutral-500">
                    {name(m.scope)} · {ago(m.createdAt)}
                  </p>
                  {j.worked?.length ? <p className="text-xs">✅ {j.worked.join(" · ")}</p> : null}
                  {j.did_not_work?.length ? <p className="text-xs">⚠️ {j.did_not_work.join(" · ")}</p> : null}
                  {j.lessons?.length ? <p className="text-xs font-semibold">💡 {j.lessons.join(" · ")}</p> : null}
                </li>
              );
            })}
            {lessons.length === 0 && <li className="text-neutral-500">עדיין אין לקחים.</li>}
          </ul>
        </Card>
      </div>

      <Card title="תוכן שפורסם בפועל (עם כתובת אמיתית) ותוצאותיו">
        <ul className="divide-y divide-black/5 text-sm">
          {published.map((p) => {
            const m = p.metrics ? (JSON.parse(p.metrics) as Record<string, number | string>) : null;
            return (
              <li key={p.id} className="flex items-start justify-between gap-3 py-2.5">
                <div>
                  <p className="font-semibold">{p.title}</p>
                  <p className="text-xs text-neutral-500" dir="ltr">
                    {p.channel}
                  </p>
                  {p.externalUrl && (
                    <a href={p.externalUrl} target="_blank" rel="noreferrer" className="text-xs font-bold text-[#6D28D9]" dir="ltr">
                      {p.externalUrl}
                    </a>
                  )}
                </div>
                <div className="text-end text-xs text-neutral-600">
                  {m ? Object.entries(m).filter(([k]) => k !== "checkedAt").map(([k, v]) => <p key={k}>{k}: {String(v)}</p>) : <p>טרם נמדד</p>}
                  <p className="text-neutral-400">{ago(p.publishedAt)}</p>
                </div>
              </li>
            );
          })}
          {published.length === 0 && <li className="py-3 text-neutral-500">עדיין לא פורסם תוכן.</li>}
        </ul>
      </Card>
    </div>
  );
}
