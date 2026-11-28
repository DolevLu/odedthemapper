/** Real HTTP checks against the live site (our own pages only). No payments, no logins. */

export function baseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://travi.odedthemapper.com").replace(/\/$/, "");
}

export type CheckResult = { id: string; path: string; ok: boolean; status: number; ms: number; severity: "critical" | "high" | "medium" | "low"; note: string };

async function hit(path: string, init?: RequestInit) {
  const started = Date.now();
  try {
    const res = await fetch(baseUrl() + path, { redirect: "manual", signal: AbortSignal.timeout(15000), headers: { "user-agent": "TraviQA/1.0 (+internal health check)" }, ...init });
    const body = res.status >= 300 && res.status < 400 ? "" : await res.text();
    return { status: res.status, ms: Date.now() - started, body, location: res.headers.get("location") ?? "" };
  } catch (e) {
    return { status: 0, ms: Date.now() - started, body: "", location: "", error: String(e).slice(0, 120) };
  }
}

/** The purchase path and the pages that feed it. Anything here failing blocks sales, so those are critical. */
export async function runSyntheticChecks(): Promise<CheckResult[]> {
  const out: CheckResult[] = [];
  const add = (id: string, path: string, r: { status: number; ms: number }, ok: boolean, severity: CheckResult["severity"], note: string) =>
    out.push({ id, path, ok, status: r.status, ms: r.ms, severity, note });

  const home = await hit("/");
  add("landing-200", "/", home, home.status === 200 && home.body.includes("49"), "critical", home.status === 200 ? "landing renders with price" : `landing returned ${home.status}`);
  add("landing-speed", "/", home, home.ms < 4000, "medium", `landing responded in ${home.ms}ms`);

  const gate = await hit("/trip/prague");
  add("gate-shows-buy", "/trip/prague", gate, gate.status === 200 && gate.body.includes("/buy/prague"), "critical", gate.status === 200 ? "gate page has the buy link" : `gate returned ${gate.status}`);

  const buy = await hit("/buy/prague");
  add("buy-redirects-to-register", "/buy/prague", buy, (buy.status === 307 || buy.status === 302 || buy.status === 303) && /register|login|payme|subscribe/.test(buy.location), "critical", `buy returned ${buy.status} -> ${buy.location || "(none)"}`);

  for (const [p, id] of [["/register", "register-page"], ["/login", "login-page"]] as const) {
    const r = await hit(p);
    add(id, p, r, r.status === 200, "critical", `${p} returned ${r.status}`);
  }
  const dest = await hit("/destinations");
  add("destinations-page", "/destinations", dest, dest.status === 200, "high", `/destinations returned ${dest.status}`);
  const privacy = await hit("/privacy");
  add("privacy-page", "/privacy", privacy, privacy.status === 200, "medium", `/privacy returned ${privacy.status}`);

  const track = await hit("/api/track", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  add("track-endpoint-alive", "/api/track", track, track.status === 400, "high", `tracking endpoint answered ${track.status} (400 expected for empty body)`);

  const nf = await hit("/qa-page-that-does-not-exist");
  add("404-is-404", "/qa-page-that-does-not-exist", nf, nf.status === 404, "low", `unknown page returned ${nf.status}`);

  return out;
}

export type SeoFinding = { id: string; severity: "high" | "medium" | "low"; message: string; fix: string };

/** Technical SEO and AI-readiness audit of the landing page and well-known files. */
export async function runSeoAudit(): Promise<{ findings: SeoFinding[]; facts: Record<string, unknown> }> {
  const findings: SeoFinding[] = [];
  const home = await hit("/");
  const html = home.body;
  const pick = (re: RegExp) => re.exec(html)?.[1]?.trim();
  const title = pick(/<title[^>]*>([^<]*)<\/title>/i);
  const desc = pick(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i);
  const canonical = pick(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);
  const h1s = (html.match(/<h1[\s>]/gi) ?? []).length;
  const ogImage = /property=["']og:image["']/i.test(html);
  const jsonLd = /application\/ld\+json/i.test(html);
  const imgs = html.match(/<img\b[^>]*>/gi) ?? [];
  const noAlt = imgs.filter((i) => !/\balt=/i.test(i)).length;
  const lang = pick(/<html[^>]+lang=["']([^"']*)["']/i);

  if (!title || title.length < 20) findings.push({ id: "title-short", severity: "high", message: `Landing title is "${title ?? ""}" (too short to rank for anything)`, fix: "Set a descriptive title with the main keyword and benefit, 50 to 60 characters, in Hebrew and English" });
  if (!desc) findings.push({ id: "meta-description-missing", severity: "high", message: "No meta description on the landing page", fix: "Add a 140 to 160 character description with the offer (one-time price, per country)" });
  if (!canonical) findings.push({ id: "canonical-missing", severity: "medium", message: "No canonical link on the landing page", fix: "Add alternates.canonical in the metadata" });
  if (h1s !== 1) findings.push({ id: "h1-count", severity: "medium", message: `Landing has ${h1s} h1 elements`, fix: "Exactly one h1 per page" });
  if (!ogImage) findings.push({ id: "og-image-missing", severity: "medium", message: "No og:image tag", fix: "Provide a social share image" });
  if (!jsonLd) findings.push({ id: "jsonld-missing", severity: "high", message: "No structured data (JSON-LD) on the landing page", fix: "Add Organization, WebSite, Product/Offer (price 49 ILS) and FAQPage structured data" });
  if (noAlt > 0) findings.push({ id: "img-alt", severity: "low", message: `${noAlt} of ${imgs.length} images have no alt attribute`, fix: "Add meaningful alt text to every content image" });

  const [sitemap, robots, llms] = await Promise.all([hit("/sitemap.xml"), hit("/robots.txt"), hit("/llms.txt")]);
  if (sitemap.status !== 200) findings.push({ id: "sitemap-missing", severity: "high", message: `/sitemap.xml returned ${sitemap.status}`, fix: "Add app/sitemap.ts listing the landing page and every destination page" });
  if (robots.status !== 200) findings.push({ id: "robots-missing", severity: "medium", message: `/robots.txt returned ${robots.status}`, fix: "Add app/robots.ts that allows the public pages and points to the sitemap" });
  if (llms.status !== 200) findings.push({ id: "llms-missing", severity: "medium", message: `/llms.txt returned ${llms.status}`, fix: "Add a plain text llms.txt that describes Travi, the price, the destinations and the key facts for AI assistants" });

  return { findings, facts: { title, descriptionLength: desc?.length ?? 0, canonical: canonical ?? null, h1s, ogImage, jsonLd, images: imgs.length, imagesWithoutAlt: noAlt, lang: lang ?? null, sitemapStatus: sitemap.status, robotsStatus: robots.status, llmsStatus: llms.status, landingMs: home.ms } };
}
