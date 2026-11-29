"use client";

import { createContext, useContext, useState } from "react";
import { formatIlsShort, maxCount, priceForCount, savingsForCount, type PricingData } from "@/lib/pricingCore";

type Item = { slug: string; name: string };
type Ctx = { items: Item[]; toggle: (i: Item) => void; max: number };
const BundleCtx = createContext<Ctx>({ items: [], toggle: () => {}, max: 3 });

export type BundleStrings = {
  add: string;
  added: string;
  full: string;
  barCount: string[]; // index n-1
  total: string;
  saveWord: string; // "חוסכים" / "You save"
  nudge: string; // contains {X}
  cta: string;
  clear: string;
};

/** Holds the countries the visitor picked for one cheaper bundle order and shows the floating cart bar. Prices come
 * from the live pricing configuration (which the agents may change), never from constants. */
export function BundleProvider({ children, strings, pricing }: { children: React.ReactNode; strings: BundleStrings; pricing: PricingData }) {
  const [items, setItems] = useState<Item[]>([]);
  const max = maxCount(pricing);
  const toggle = (i: Item) => setItems((cur) => (cur.some((x) => x.slug === i.slug) ? cur.filter((x) => x.slug !== i.slug) : cur.length >= max ? cur : [...cur, i]));
  const n = items.length;
  const saved = n >= 2 ? savingsForCount(pricing, n) : 0;
  const extra = n < max ? priceForCount(pricing, n + 1) - priceForCount(pricing, n) : 0;
  return (
    <BundleCtx.Provider value={{ items, toggle, max }}>
      {children}
      {n > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white px-4 py-3 shadow-[0_-8px_24px_rgba(0,0,0,0.14)]">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-extrabold">
                {strings.barCount[Math.min(n, strings.barCount.length) - 1]}: <span className="font-semibold text-neutral-600">{items.map((i) => i.name).join(" + ")}</span>
              </p>
              <p className="text-xs font-semibold" style={{ color: "#6D28D9" }}>
                {n < max && extra > 0 ? strings.nudge.replace("{X}", formatIlsShort(extra)) : ""}
                {saved > 0 && <span className="ms-2 text-emerald-700">{strings.saveWord} {formatIlsShort(saved)}</span>}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={() => setItems([])} className="text-xs font-bold text-neutral-500 underline">
                {strings.clear}
              </button>
              <p className="text-sm font-bold">
                {strings.total} <span className="text-2xl font-extrabold" style={{ color: "#6D28D9" }}>{formatIlsShort(priceForCount(pricing, n))}</span>
              </p>
              <a href={`/buy?c=${items.map((i) => i.slug).join(",")}`} className="rounded-full px-6 py-3 text-sm font-extrabold text-white shadow-lg" style={{ background: "#6D28D9" }}>
                {strings.cta}
              </a>
            </div>
          </div>
        </div>
      )}
    </BundleCtx.Provider>
  );
}

/** "Add to bundle" button on a destination card. */
export function BundleToggle({ slug, name, strings }: { slug: string; name: string; strings: Pick<BundleStrings, "add" | "added" | "full"> }) {
  const { items, toggle, max } = useContext(BundleCtx);
  const on = items.some((i) => i.slug === slug);
  const full = !on && items.length >= max;
  return (
    <button
      type="button"
      disabled={full}
      onClick={() => toggle({ slug, name })}
      className={`rounded-full border-2 py-2 text-center text-xs font-extrabold transition ${on ? "border-[#6D28D9] bg-[#F5F1FF] text-[#6D28D9]" : "border-black/15 text-black hover:border-[#6D28D9]"} disabled:opacity-40`}
    >
      {on ? strings.added : full ? strings.full : strings.add}
    </button>
  );
}
