"use client";

import { useEffect } from "react";

function rand() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
function getCookie(name: string): string | null {
  const m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : null;
}
function setCookie(name: string, value: string, days: number) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${days * 86400}; SameSite=Lax`;
}

/** First-party visit beacon for the landing page: records the view and, the first time, the first-touch source
 * (utm_*, ?ref=<partner code>, or the referrer host) in a cookie used later for sign-up / purchase attribution. */
export function TrackBeacon({ path = "/" }: { path?: string }) {
  useEffect(() => {
    try {
      let v = getCookie("travi_vid");
      if (!v) {
        v = rand();
        setCookie("travi_vid", v, 365);
      }
      const q = new URLSearchParams(location.search);
      const ref = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : "";
      const ownHost = ref === location.hostname.replace(/^www\./, "");
      const s = q.get("utm_source") || (q.get("ref") ? "partner:" + q.get("ref") : "") || (ref && !ownHost ? ref : "");
      const m = q.get("utm_medium") || (q.get("ref") ? "partner" : "");
      const c = q.get("utm_campaign") || "";
      if (!getCookie("travi_ft")) setCookie("travi_ft", JSON.stringify({ s: s || "direct", m, c, v }), 90);
      const body = JSON.stringify({ type: "view", v, path, s: s || "direct", m, c, ref: ownHost ? "" : document.referrer });
      if (navigator.sendBeacon) navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
      else fetch("/api/track", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
    } catch {
      // tracking must never break the page
    }
  }, [path]);
  return null;
}
