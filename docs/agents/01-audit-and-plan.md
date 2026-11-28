# Travi Autonomous Company: Phase 1 Audit and Implementation Plan

Date: 2026-11-28. Written from the real codebase, nothing assumed.

## 1. What exists today (audit)

| Area | What is there |
|---|---|
| Stack | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind 4, Prisma 6, Supabase Postgres, NextAuth v5 (JWT), hosted on Vercel (region fra1), Capacitor Android wrapper that loads the production site |
| Database | 52 Prisma models. Business ones: `User`, `Subscription` (+`SubscriptionDestination`, `SubscriptionMember`), `PromoCode`, `Destination` and content (`Area`, `Category`, `PointOfInterest`...), usage (`Favorite`, `Itinerary*`, `SavedMapPin`, `AlbumMedia`, `Expense`, `LocationPing`...), `Feedback`, `ClientErrorReport`, quotas (`ApiUsage`, `AiChatUsage`) |
| Payments | PayMe (hosted fields + generate-sale + server callback). Country plan: one-time ₪49, `Subscription.planKey = "country"`, `status` pending then active. `pending` country rows are the only "checkout initiated" signal |
| Admin | `/admin`: finance (from Subscription rows), usage (from product tables), users (with `lastSeenAt` presence), subscriptions, promo codes, feedback, destinations |
| Alerts | `notifyAdmins` pushes via web push / FCM. No email sending infrastructure |
| AI | Gemini REST (`lib/gemini.ts`, 3 model fallback). Per-user caps (`countryAi.ts`, `apiQuota.ts`) |
| Scheduling | One Vercel cron (`/api/cron/notifications`, daily 06:00, protected by `CRON_SECRET`). Vercel Hobby allows only daily crons |
| Env | Postgres, Auth, Google, PayMe, Stripe (unused), Google Maps, Gemini, VAPID, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL` |
| Landing / sales | New store-style landing at `/`, `/buy/[slug]`, platform gate (`CountryGate`) |

## 2. Gaps found

1. **No visitor tracking and no attribution.** There is no page-view table, no UTM capture, no first-touch source on users or on purchases. Without this the Growth Analyst cannot say which channel or post produced a sale, and "visitors" in the funnel does not exist. This is the most important gap.
2. No job queue / agent runtime / task store / agent memory / experiment log / performance reviews.
3. Scheduler too coarse for agents (daily only).
4. No integrations to publish: Instagram / TikTok / Facebook / LinkedIn / YouTube APIs, email sending, web search, SEO tools (Search Console, Ahrefs). None of these has credentials in the project.
5. No GitHub CLI / repo secrets access from this machine, so GitHub Actions secrets are not an option here.
6. No page-level conversion events beyond Subscription rows.

## 3. Hard limits (stated honestly, they shape the design)

- **Money**: the owner's standing rule is no paid services. The runtime therefore uses only free infrastructure (existing Vercel + Supabase + a free Cloudflare Worker cron) and Gemini under a hard daily call budget that is tracked in the database. If the Gemini key is on a paid plan, usage is still capped by that budget.
- **Posting / outreach**: no official API posts into Facebook groups; Instagram / TikTok / LinkedIn / YouTube need the owner's own approved developer tokens; nothing can send email or DMs today. Agents therefore **prepare** posts and outreach into an **Outbox** with status `draft`. The dashboard never shows a draft as published. When the owner connects a token, the same Outbox item can be published automatically.
- **Code changes**: an agent running inside a Vercel function cannot safely edit and deploy production code. The Developer agent produces change proposals and bug triage tasks; code changes are applied through Claude Code sessions (with git branch, tests, rollback) and recorded back as completed tasks.
- **Platform rules**: no spam, no impersonation, no fabricated partners, reviews, or numbers.

## 4. Architecture (extends the existing app, nothing rebuilt)

```
Cloudflare Worker cron (free, every 15 min)  ->  POST /api/agents/tick  (Bearer CRON_SECRET)
Vercel cron (daily, existing mechanism)      ->  POST /api/agents/tick?job=daily
                                   |
                         lib/agents/runtime.ts
   pick runnable task (row lock) -> run agent handler -> write AgentRun + AgentEvent
   agent with an empty queue -> plan() creates its own tasks (initiative)
                                   |
   tools (real data only): metrics (DB funnel), siteChecks (HTTP + SEO crawl of our own site),
   llm (Gemini, budgeted), outbox (drafts), memory (org + per agent, append only)
                                   |
   Prisma tables: AgentDef AgentTask AgentEvent AgentRun AgentMemory AgentExperiment
                  AgentReview AgentOutbox PartnerLead BugReport TrackEvent
                                   |
   /admin/command-center (inside existing admin): dashboard, agent profiles, tasks, funnel, reports
```

Principles enforced in code:
- Every `AgentEvent` has a `kind`: `done` (verified action), `observation` (measured fact), `proposal` (not executed), `blocked` (needs permission or credential), `handoff`, `decision`. Nothing is shown as done unless the handler verified it.
- A task is `done` only when its handler returns a verified result; otherwise `failed` with a reason or `blocked`.
- Idempotency: `dedupeKey` unique on tasks, lock fields (`lockedUntil`) prevent double execution; a crashed run is recovered when the lock expires.
- Memory is append only; retired agents keep their history (status `retired`, nothing deleted).
- Permissions per agent live in `AgentDef.permissions`; out-of-scope actions create a `blocked` event and the agent continues with other work.

## 4b. Attribution plan (built first, everything else depends on it)

- First-party beacon `/api/track` (no third party, no cookies beyond a first-party visitor id) records landing views with `utm_source / utm_medium / utm_campaign / ref`.
- First-touch source is stored on `User` at registration and on the pending `Subscription` at checkout, so every purchase has a channel.
- Partner links `/?ref=<code>` map to `PartnerLead.trackingCode`.

## 5. Phases and status

| Phase | Scope | Status |
|---|---|---|
| 1 | Audit and plan | this document |
| 2 | Core: schema, runtime, scheduler, memory, logging, performance tracking, attribution | see git history |
| 3 | Marketing agents (Social, Partnerships, SEO, GEO, Community, Growth Analyst) | |
| 4 | Product agents (QA, Developer, UI/UX) | |
| 5 | CEO agent and Command Center | |
| 6 | Testing and optimization | |
| 7 | Autonomous operation | |

Sales goals encoded in the CEO agent: week 1 at least 10, month 1: 30, month 2: 100, month 3: 500. Note: 10 in the first week is a faster pace than 30 per month (about 7 per week), so after week 1 the CEO reports the required weekly pace against the remaining monthly gap.
