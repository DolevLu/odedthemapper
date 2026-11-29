/** The storefront's pricing and packaging, stored in the database so the agents can change it by themselves
 * (owner decision 2026-11-29: "everything is open, whatever brings sales"). Every change is a new versioned row, so
 * history is kept and any change can be rolled back. The agents act inside the guardrails below. */

export type PricingCopy = { heroA?: string; heroB?: string; heroSub?: string; promo?: string };
export type PricingData = {
  singleCents: number;
  tiers: { count: number; cents: number }[]; // bundles of 2..maxCount countries (count 1 is singleCents)
  highlightCount: number; // which package is shown as the recommended one
  copy?: { he?: PricingCopy; en?: PricingCopy };
};

export const DEFAULT_PRICING: PricingData = {
  singleCents: 4900,
  tiers: [
    { count: 2, cents: 7900 },
    { count: 3, cents: 9900 },
  ],
  highlightCount: 3,
};

/** What the agents may NOT cross. Money floor: payment fees and the per country AI allowance are covered at 29+. */
export const GUARDRAILS = {
  singleMinCents: 2900,
  singleMaxCents: 7900,
  perCountryFloorCents: 2000,
  maxBundleCount: 5,
  maxChangeFraction: 0.3, // one change may move a price by at most 30%
  minDaysBetweenChanges: 7, // so every change can be measured before the next one
};

export function maxCount(d: PricingData): number {
  return Math.max(1, ...d.tiers.map((t) => t.count));
}

export function priceForCount(d: PricingData, n: number): number {
  const c = Math.max(1, Math.min(maxCount(d), Math.round(n)));
  if (c === 1) return d.singleCents;
  return d.tiers.find((t) => t.count === c)?.cents ?? d.singleCents * c;
}

export function savingsForCount(d: PricingData, n: number): number {
  const c = Math.max(1, Math.min(maxCount(d), Math.round(n)));
  return d.singleCents * c - priceForCount(d, c);
}

const ils = (cents: number) => {
  const v = cents / 100;
  return `₪${Number.isInteger(v) ? v : v.toFixed(1)}`;
};
export { ils as formatIlsShort };

/** Text tokens replaced inside the landing copy ({P} = single price etc.), so prices are never hardcoded in copy. */
export function priceTokens(d: PricingData): Record<string, string> {
  const t: Record<string, string> = { "{P}": ils(d.singleCents), "{P7}": ils(Math.round(d.singleCents / 7)) };
  for (let n = 2; n <= GUARDRAILS.maxBundleCount; n++) {
    t[`{T${n}}`] = ils(priceForCount(d, n));
    t[`{E${n}}`] = ils(Math.round(priceForCount(d, n) / n));
    t[`{S${n}}`] = ils(savingsForCount(d, n));
  }
  return t;
}

const DASHES = /[—–]/;
const PRICE_IN_TEXT = /₪\s?\d|\d\s?₪|\bILS\s?\d/i;

function validCopy(c: PricingCopy | undefined, where: string): string | null {
  if (!c) return null;
  const limits: [keyof PricingCopy, number][] = [["heroA", 60], ["heroB", 60], ["heroSub", 200], ["promo", 140]];
  for (const [k, max] of limits) {
    const v = c[k];
    if (v == null) continue;
    if (typeof v !== "string" || v.length > max) return `${where}.${k} too long`;
    if (DASHES.test(v)) return `${where}.${k} uses dash punctuation (use commas)`;
    if (PRICE_IN_TEXT.test(v)) return `${where}.${k} hardcodes a price (use {P}, {T2}, {T3} tokens)`;
  }
  return null;
}

/** Guardrails. Returns an error string, or null when the change is allowed. */
export function validatePricing(next: PricingData, prev: PricingData | null): string | null {
  const g = GUARDRAILS;
  if (!Number.isInteger(next.singleCents) || next.singleCents < g.singleMinCents || next.singleCents > g.singleMaxCents) return `single price must be between ${g.singleMinCents / 100} and ${g.singleMaxCents / 100}`;
  const counts = next.tiers.map((t) => t.count);
  if (new Set(counts).size !== counts.length) return "duplicate bundle sizes";
  const sorted = [...next.tiers].sort((a, b) => a.count - b.count);
  for (let i = 0; i < sorted.length; i++) {
    const t = sorted[i];
    if (!Number.isInteger(t.count) || t.count < 2 || t.count > g.maxBundleCount) return `bundle size ${t.count} out of range`;
    if (!Number.isInteger(t.cents)) return "bundle price must be whole agorot";
    if (t.cents >= next.singleCents * t.count) return `bundle of ${t.count} must be cheaper than ${t.count} singles`;
    if (t.cents / t.count < g.perCountryFloorCents) return `bundle of ${t.count} goes below the per-country floor`;
    if (i > 0 && t.cents <= sorted[i - 1].cents) return "bigger bundles must cost more in total";
    if (i > 0 && sorted[i - 1].count + 1 !== t.count) return "bundle sizes must be consecutive from 2";
  }
  if (sorted.length && sorted[0].count !== 2) return "bundles must start at 2 countries";
  if (next.highlightCount !== 1 && !counts.includes(next.highlightCount)) return "highlighted package does not exist";
  if (prev) {
    const f = g.maxChangeFraction;
    if (Math.abs(next.singleCents - prev.singleCents) / prev.singleCents > f) return "single price moves more than 30% in one change";
    for (const t of sorted) {
      const old = prev.tiers.find((x) => x.count === t.count);
      if (old && Math.abs(t.cents - old.cents) / old.cents > f) return `bundle ${t.count} moves more than 30% in one change`;
    }
  }
  return validCopy(next.copy?.he, "copy.he") ?? validCopy(next.copy?.en, "copy.en");
}

