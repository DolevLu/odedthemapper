import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { DEFAULT_PRICING, GUARDRAILS, validatePricing, type PricingData } from "@/lib/pricingCore";

export * from "@/lib/pricingCore";

export type PricingState = { version: number; data: PricingData; reason: string; changedBy: string; createdAt: Date };

/** The live configuration (highest active version), or the defaults when nothing was ever stored. */
export const getPricing = cache(async (): Promise<PricingState> => {
  const row = await prisma.pricingConfig.findFirst({ where: { active: true }, orderBy: { version: "desc" } });
  if (!row) return { version: 0, data: DEFAULT_PRICING, reason: "default", changedBy: "system", createdAt: new Date(0) };
  try {
    return { version: row.version, data: JSON.parse(row.config) as PricingData, reason: row.reason, changedBy: row.changedBy, createdAt: row.createdAt };
  } catch {
    return { version: 0, data: DEFAULT_PRICING, reason: "default", changedBy: "system", createdAt: new Date(0) };
  }
});

export type ApplyResult = { ok: true; version: number } | { ok: false; error: string };

/** Creates the next version if the guardrails allow it. `by` is an agent key, "owner" or "system". */
export async function applyPricingChange(next: PricingData, reason: string, by: string, opts?: { skipCooldown?: boolean }): Promise<ApplyResult> {
  const cur = await getPricing();
  const err = validatePricing(next, cur.version === 0 ? null : cur.data);
  if (err) return { ok: false, error: err };
  if (!opts?.skipCooldown && cur.version > 0 && by !== "owner") {
    const days = (Date.now() - cur.createdAt.getTime()) / 86400000;
    if (days < GUARDRAILS.minDaysBetweenChanges) return { ok: false, error: `last change was ${days.toFixed(1)} days ago, wait ${GUARDRAILS.minDaysBetweenChanges} days so it can be measured` };
  }
  const version = cur.version + 1;
  await prisma.pricingConfig.create({ data: { version, config: JSON.stringify(next), reason: reason.slice(0, 600), changedBy: by } });
  return { ok: true, version };
}

/** Rolls back by writing the older configuration as a NEW version (history is never rewritten). */
export async function rollbackPricing(toVersion: number, reason: string, by: string): Promise<ApplyResult> {
  const row = await prisma.pricingConfig.findUnique({ where: { version: toVersion } });
  if (!row) return { ok: false, error: "no such version" };
  const cur = await getPricing();
  const version = cur.version + 1;
  await prisma.pricingConfig.create({ data: { version, config: row.config, reason: `Rollback to v${toVersion}: ${reason}`.slice(0, 600), changedBy: by } });
  return { ok: true, version };
}
