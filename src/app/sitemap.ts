import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";

const BASE = "https://travi.odedthemapper.com";

/** Public pages only: the landing page, the destination list and every public destination page. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const destinations = await prisma.destination.findMany({ where: { isPublic: true, status: { in: ["preview", "live"] } }, select: { slug: true, updatedAt: true } });
  return [
    { url: `${BASE}/`, changeFrequency: "daily", priority: 1 },
    { url: `${BASE}/destinations`, changeFrequency: "weekly", priority: 0.8 },
    ...destinations.map((d) => ({ url: `${BASE}/destinations/${d.slug}`, lastModified: d.updatedAt, changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
}
