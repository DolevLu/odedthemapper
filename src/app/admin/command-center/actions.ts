"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { logEvent } from "@/lib/agents/core";
import { tick } from "@/lib/agents/runtime";
import type { AgentKey } from "@/lib/agents/registry";
import { rollbackPricing } from "@/lib/pricing";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("unauthorized");
  const u = await prisma.user.findUnique({ where: { id: session.user.id }, select: { isAdmin: true } });
  if (!u?.isAdmin) throw new Error("forbidden");
  return session.user.id;
}

/** Pause / resume / retire an agent. Retiring keeps all history, tasks, memory and events (nothing is deleted). */
export async function setAgentStatus(key: string, status: "active" | "paused" | "retired", note?: string) {
  await requireAdmin();
  await prisma.agentDef.update({ where: { key }, data: { status, retiredAt: status === "retired" ? new Date() : null, retiredNote: status === "retired" ? (note ?? null) : null } });
  await logEvent(key as AgentKey, "decision", `Owner set status to ${status}${note ? `: ${note}` : ""}`);
  revalidatePath("/admin/command-center", "layout");
}

export async function setOutboxStatus(id: string, status: "approved" | "rejected" | "published", externalUrl?: string) {
  await requireAdmin();
  const url = (externalUrl ?? "").trim();
  if (status === "published" && !/^https?:\/\//.test(url)) throw new Error("A published item needs the real post URL");
  const row = await prisma.agentOutbox.update({ where: { id }, data: { status, externalUrl: status === "published" ? url : undefined, publishedAt: status === "published" ? new Date() : undefined } });
  await logEvent(row.agentKey as AgentKey, status === "published" ? "done" : "decision", `Outbox item ${status}: ${row.title ?? row.kind}`, status === "published" ? url : undefined);
  revalidatePath("/admin/command-center", "layout");
}

export async function retryTask(id: string) {
  await requireAdmin();
  await prisma.agentTask.update({ where: { id }, data: { status: "open", attempts: 0, lockedUntil: null, lockedBy: null, failureReason: null, finishedAt: null } });
  revalidatePath("/admin/command-center", "layout");
}

export async function runTickNow() {
  await requireAdmin();
  const res = await tick(40000);
  revalidatePath("/admin/command-center", "layout");
  return res;
}

/** Owner rollback of the storefront to an earlier version (written as a new version, history is kept). */
export async function rollbackStorefront(version: number) {
  await requireAdmin();
  await rollbackPricing(version, "owner rollback from the dashboard", "owner");
  await logEvent("ceo", "decision", `Owner rolled the storefront back to v${version}`);
  revalidatePath("/", "layout");
  revalidatePath("/admin/command-center", "layout");
}
