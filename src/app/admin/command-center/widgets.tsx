"use client";

import { useEffect, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const PURPLE = "#6D28D9";

type Ev = { id: string; agentKey: string; kind: string; title: string; detail: string | null; createdAt: string };
type Feed = { events: Ev[]; totals: Record<string, number>; running: { agentKey: string; title: string }[]; lastRun: string | null };

const KIND: Record<string, [string, string]> = {
  done: ["בוצע ואומת", "bg-emerald-100 text-emerald-800"],
  observation: ["מדידה", "bg-sky-100 text-sky-800"],
  proposal: ["הצעה (לא בוצעה)", "bg-amber-100 text-amber-800"],
  blocked: ["חסום", "bg-red-100 text-red-800"],
  handoff: ["העברה", "bg-violet-100 text-violet-800"],
  decision: ["החלטה", "bg-neutral-200 text-neutral-800"],
  error: ["שגיאה", "bg-red-200 text-red-900"],
};

function ago(iso: string): string {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "ממש עכשיו";
  if (m < 60) return `לפני ${m} דק׳`;
  const h = Math.round(m / 60);
  return h < 48 ? `לפני ${h} שע׳` : `לפני ${Math.round(h / 24)} ימים`;
}

/** Polls the feed every 15 seconds so the page updates by itself while it is open. */
export function LiveFeed({ initial }: { initial: Feed }) {
  const [feed, setFeed] = useState<Feed>(initial);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch("/api/agents/feed", { cache: "no-store" });
        if (r.ok && alive) {
          setFeed(await r.json());
          setFresh(true);
          setTimeout(() => setFresh(false), 800);
        }
      } catch {
        // keep the last data
      }
    };
    const id = setInterval(tick, 15000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <span className={`inline-flex items-center gap-1.5 font-bold ${fresh ? "text-emerald-700" : "text-neutral-500"}`}>
          <span className={`h-2 w-2 rounded-full ${fresh ? "bg-emerald-500" : "bg-neutral-300"}`} />
          מתעדכן בלייב כל 15 שניות
        </span>
        {feed.running.map((r) => (
          <span key={r.agentKey + r.title} className="rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-800">
            ⚙️ {r.agentKey}: {r.title}
          </span>
        ))}
      </div>
      <ul className="divide-y divide-black/5">
        {feed.events.map((e) => {
          const k = KIND[e.kind] ?? [e.kind, "bg-neutral-100 text-neutral-700"];
          return (
            <li key={e.id} className="flex gap-3 py-2.5 text-sm">
              <div className="w-28 shrink-0">
                <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${k[1]}`}>{k[0]}</span>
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
          );
        })}
        {feed.events.length === 0 && <li className="py-4 text-sm text-neutral-500">עדיין אין פעילות.</li>}
      </ul>
    </div>
  );
}

export function TrendChart({ data, keys }: { data: Record<string, number | string>[]; keys: { key: string; label: string; color: string }[] }) {
  return (
    <div className="h-56 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            {keys.map((k) => (
              <linearGradient key={k.key} id={`g-${k.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={k.color} stopOpacity={0.35} />
                <stop offset="100%" stopColor={k.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke="#eee" vertical={false} />
          <XAxis dataKey="day" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip />
          {keys.map((k) => (
            <Area key={k.key} type="monotone" dataKey={k.key} name={k.label} stroke={k.color} strokeWidth={2} fill={`url(#g-${k.key})`} />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MiniBars({ data }: { data: { day: string; n: number }[] }) {
  return (
    <div className="h-10 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <Bar dataKey="n" fill={PURPLE} radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Spark({ data, dataKey, color = PURPLE }: { data: Record<string, number | string>[]; dataKey: string; color?: string }) {
  return (
    <div className="h-12 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
          <Area type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} fill={color} fillOpacity={0.12} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Circular progress toward the active sales goal, with days left in the middle. */
export function GoalRing({ sales, target, label, daysLeft, pace }: { sales: number; target: number; label: string; daysLeft: number; pace: number | null }) {
  const r = 78;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, target ? sales / target : 0);
  return (
    <div className="flex flex-col items-center">
      <svg width="200" height="200" viewBox="0 0 200 200" role="img" aria-label={`${sales} of ${target}`}>
        <circle cx="100" cy="100" r={r} fill="none" stroke="#EEE9FB" strokeWidth="16" />
        <circle cx="100" cy="100" r={r} fill="none" stroke={PURPLE} strokeWidth="16" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 100 100)" />
        <text x="100" y="98" textAnchor="middle" fontSize="44" fontWeight="800" fill="#111">
          {sales}/{target}
        </text>
        <text x="100" y="126" textAnchor="middle" fontSize="14" fill="#666">
          מכירות · {label}
        </text>
      </svg>
      <p className="mt-1 text-sm font-bold">נותרו {daysLeft} ימים</p>
      {pace != null && <p className="text-xs text-neutral-500">קצב נדרש: {pace} בשבוע</p>}
    </div>
  );
}
