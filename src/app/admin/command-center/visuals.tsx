import type { Thumb } from "@/lib/agents/latest";
import { StatusBadge } from "./ui";

/** Small visual building blocks: media tiles, message bubbles and link chips. */

const STATUS_TEXT: Record<string, string> = { draft: "טיוטה", approved: "נשלח, ממתין", published: "פורסם", rejected: "נדחה" };

export function Tile({ t, size = "md" }: { t: Thumb; size?: "sm" | "md" }) {
  const h = size === "sm" ? "h-16 w-16" : "h-40 w-full";
  const badge = t.status ? (
    <span className={`absolute start-1 top-1 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold text-white ${t.status === "published" ? "bg-emerald-600" : t.status === "approved" ? "bg-amber-500" : "bg-neutral-500"}`}>{STATUS_TEXT[t.status] ?? t.status}</span>
  ) : null;
  if (t.type === "image" || t.type === "video") {
    return (
      <div className={`relative overflow-hidden rounded-xl border border-black/10 bg-neutral-50 ${h}`}>
        {t.type === "video" ? (
          <video src={t.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={t.url} alt="" className="h-full w-full object-cover" />
        )}
        {t.type === "video" && <span className="absolute bottom-1 end-1 rounded bg-black/70 px-1 text-[10px] text-white">▶</span>}
        {badge}
      </div>
    );
  }
  if (t.type === "link") {
    return (
      <a href={t.url} target="_blank" rel="noreferrer" className={`relative flex items-center justify-center rounded-xl border border-[#6D28D9]/30 bg-[#F5F1FF] text-xl text-[#6D28D9] ${h}`}>
        🔗
        {badge}
      </a>
    );
  }
  return (
    <div className={`relative overflow-hidden rounded-xl border border-black/10 bg-[#F5F1FF] p-1.5 text-[10px] leading-tight text-neutral-700 ${h}`}>
      {size === "sm" ? "💬" : t.text}
      {badge}
    </div>
  );
}

export function Bubble({ text, who, status, at }: { text: string; who: string; status?: string; at?: string }) {
  return (
    <div className="max-w-[92%] rounded-2xl rounded-es-sm bg-[#F5F1FF] px-3 py-2 text-sm">
      <p className="mb-0.5 text-[11px] font-bold text-[#6D28D9]">
        {who}
        {status && <span className="ms-2 font-normal text-neutral-500">{STATUS_TEXT[status] ?? status}</span>}
        {at && <span className="ms-2 font-normal text-neutral-400">{at}</span>}
      </p>
      <p className="whitespace-pre-wrap text-neutral-800">{text}</p>
    </div>
  );
}

export function LinkChip({ url, label, status }: { url: string; label: string; status?: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-bold hover:border-[#6D28D9]">
      <span>🔗</span>
      <span className="max-w-[16rem] truncate" dir="ltr">
        {label}
      </span>
      {status && <StatusBadge status={status} />}
    </a>
  );
}

export function SectionTitle({ icon, children, count }: { icon: string; children: React.ReactNode; count?: number }) {
  return (
    <h3 className="mb-2 flex items-center gap-2 text-base font-extrabold">
      <span>{icon}</span>
      {children}
      {count != null && <span className="rounded-full bg-[#F5F1FF] px-2 text-xs text-[#6D28D9]">{count}</span>}
    </h3>
  );
}
