import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/trip", "/buy", "/subscribe", "/account", "/share"] }],
    sitemap: "https://travi.odedthemapper.com/sitemap.xml",
  };
}
