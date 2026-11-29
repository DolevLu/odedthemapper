import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const PURPLE = "#6D28D9";

/** Command Center is owner-only (not org-tier admins). */
export async function requireOwner() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/admin/command-center");
  const u = await prisma.user.findUnique({ where: { id: session.user.id }, select: { isAdmin: true } });
  if (!u?.isAdmin) redirect("/admin");
}

const KIND: Record<string, { label: string; cls: string }> = {
  done: { label: "בוצע ואומת", cls: "bg-emerald-100 text-emerald-800" },
  observation: { label: "מדידה", cls: "bg-sky-100 text-sky-800" },
  proposal: { label: "הצעה (לא בוצעה)", cls: "bg-amber-100 text-amber-800" },
  blocked: { label: "חסום", cls: "bg-red-100 text-red-800" },
  handoff: { label: "העברה", cls: "bg-violet-100 text-violet-800" },
  decision: { label: "החלטה", cls: "bg-neutral-200 text-neutral-800" },
  error: { label: "שגיאה", cls: "bg-red-200 text-red-900" },
};

export function KindBadge({ kind }: { kind: string }) {
  const k = KIND[kind] ?? { label: kind, cls: "bg-neutral-100 text-neutral-700" };
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${k.cls}`}>{k.label}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const cls: Record<string, string> = {
    done: "bg-emerald-100 text-emerald-800",
    open: "bg-neutral-100 text-neutral-700",
    in_progress: "bg-sky-100 text-sky-800",
    failed: "bg-red-100 text-red-800",
    blocked: "bg-amber-100 text-amber-800",
    cancelled: "bg-neutral-100 text-neutral-500",
    active: "bg-emerald-100 text-emerald-800",
    paused: "bg-amber-100 text-amber-800",
    retired: "bg-neutral-200 text-neutral-600",
    draft: "bg-neutral-100 text-neutral-700",
    approved: "bg-sky-100 text-sky-800",
    published: "bg-emerald-100 text-emerald-800",
    rejected: "bg-red-100 text-red-800",
    Excellent: "bg-emerald-100 text-emerald-800",
    Good: "bg-sky-100 text-sky-800",
    Underperforming: "bg-amber-100 text-amber-800",
    Critical: "bg-red-100 text-red-800",
    NoData: "bg-neutral-100 text-neutral-600",
  };
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${cls[status] ?? "bg-neutral-100 text-neutral-700"}`}>{status}</span>;
}

export function Card({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-black/10 bg-white p-5 ${className}`}>
      {title && <h2 className="mb-3 text-base font-extrabold">{title}</h2>}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-black/10 bg-white p-4">
      <p className="text-xs font-bold text-neutral-500">{label}</p>
      <p className="mt-1 text-3xl font-extrabold" style={{ color: PURPLE }} dir="ltr">
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-neutral-500">{sub}</p>}
    </div>
  );
}

export function SubNav() {
  const items = [
    ["/admin/command-center", "סקירה"],
    ["/admin/command-center/deliverables", "תוצרים"],
    ["/admin/command-center/store", "חנות וחבילות"],
    ["/admin/command-center/intel", "מודיעין שוק ומתחרים"],
    ["/admin/command-center/pipeline", "שותפים והסכמים"],
    ["/admin/command-center/learning", "למידה וניסויים"],
    ["/admin/command-center/tasks", "משימות"],
    ["/admin/command-center/outbox", "Outbox (טיוטות)"],
    ["/admin/command-center/reports", "דוחות וציונים"],
    ["/admin/command-center/bugs", "באגים"],
  ];
  return (
    <nav className="mb-6 flex flex-wrap gap-2 text-sm font-bold">
      {items.map(([href, label]) => (
        <Link key={href} href={href} className="rounded-full border border-black/10 bg-white px-4 py-1.5 hover:border-[#6D28D9] hover:text-[#6D28D9]">
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function ago(d: Date | string | null | undefined): string {
  if (!d) return "-";
  const ms = Date.now() - new Date(d).getTime();
  const m = Math.round(ms / 60000);
  if (m < 1) return "ממש עכשיו";
  if (m < 60) return `לפני ${m} דק׳`;
  const h = Math.round(m / 60);
  if (h < 48) return `לפני ${h} שע׳`;
  return `לפני ${Math.round(h / 24)} ימים`;
}
