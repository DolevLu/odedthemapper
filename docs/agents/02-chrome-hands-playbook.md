# Travi agents: playbook for the Chrome "hands" (scheduled local sessions)

The Travi agent runtime (cloud, 24/7) prepares work. Scheduled sessions on the owner's computer are the **hands**: they use the owner's logged in Chrome (Instagram `travi.the.app`, Facebook personal profile, TikTok) to publish and to collect results, and report everything back through the ingest API. Nothing is "published" in the dashboard unless it was reported here with a real URL.

The owner authorised, in chat on 2026-11-28/29, publishing and outreach through Chrome without approvals, free only (no paid tools, no API keys).

## 0. Setup every run
- Repo: `C:\Dolev\Claude OdedTheMapper`. Secret: `CRON_SECRET` in `.env` (read it with node, never print it, never paste it anywhere else).
- API base: `https://travi.odedthemapper.com/api/agents/ingest` with header `Authorization: Bearer <CRON_SECRET>`.
- Helper (use it): `node marketing/video/ingest.cjs <action> '<json>'` prints the JSON response. `node marketing/video/ingest.cjs state` shows today's quotas.
- Chrome tools: load with ToolSearch (`mcp__claude-in-chrome__*`), call `tabs_context_mcp` first, open your own tab, close it at the end.
- If Chrome is not connected: log one `blocked` event (`event` action) and stop. Do not retry.

## 1. Hard rules
0. **INSTAGRAM POSTING IS STOPPED (owner, 2026-12-01).** Never post, story or reel on Instagram. The API ceiling for `instagram` is 0. Instagram is used only for the research and DM jobs (sections 3 and 4) unless the owner says otherwise.
1. Quality over volume. Daily ceilings are enforced by the API (`claim_outbox` returns fewer items when the ceiling is reached): Instagram 1, TikTok 1, Facebook groups 4, DMs 5 Instagram / 3 Facebook / 3 TikTok.
2. Never post in a group that is not about travel. The owner's profile is in about 306 groups, most are therapists, beauty and business groups: skip them. Travel groups are the "... For Travelers" and "... לישראלים" groups. One post per group per 7 days. Read the group description/rules first; if promotion is banned, post only the value part with no link.
3. Honest content only: no invented reviews, stats, testimonials, partners or numbers. Facts about Travi: ILS 49 per country one time, access forever, 3 AI uses per country, Hebrew, map plus day route plus assistant plus phrasebook, works offline. Destinations: see `https://travi.odedthemapper.com/llms.txt`.
4. Copy style: Hebrew, outcome first (the result of a trip that is already planned), a hook in the first line, one concrete question that invites comments, price only in the call to action. No dash punctuation (no em dash, en dash or hyphen used as a separator): use commas and periods. Brand look for images: white background, black text, purple (#6D28D9) accent.
5. Stop immediately and report a `blocked` event if you meet a captcha, checkpoint, "action blocked", login wall, or a warning from a platform. Never try to bypass it, never retry in a loop.
6. Do not follow, like or comment in bulk. Do not DM anyone who has not been selected as a real lead by the research job.
7. Never change passwords, account settings, payment details, or anything not in this playbook.

## 2. Publish job (daily)
1. `ingest.cjs state` and read the quotas.
2. For each channel (`instagram`, `tiktok`, `facebook_group`) with room: `claim_outbox` `{"channel": "...", "limit": 1}`.
3. Rewrite the claimed draft if it is weak (keep the idea, fix language, remove promises such as "I will send you", keep the tracked link). Render the image with `node marketing/video/post-image.cjs <out.png> "<kicker>" "<line1>" "<line2>" "<sub>"` (saves a 1080x1350 PNG; keep the out file inside the session scratchpad so `file_upload` can read it).
4. Publish:
   - **Instagram** (https://www.instagram.com/): `find` "New post Create" link, click it, click "Post" in the small menu, `find` the file input and `file_upload` the PNG, click Next twice, click the caption box and `type` the caption, click Share, wait until "Your post has been shared". Then open the profile and read the newest `/p/<id>/` URL with javascript_tool.
   - **Facebook group** (`https://www.facebook.com/groups/<id>`): open the composer ("כאן כותבים..."), type the text (do not type "1." style numbered lists: Facebook auto formats them and duplicates numbers; use emoji bullets), click "פרסום". Facebook may answer that the post was sent to admins for approval: report that as status `approved` with a note, not `published`.
   - **TikTok** (https://www.tiktok.com/upload): upload a video made with ffmpeg from the clips in `marketing/video/clips` or a slideshow built from the post image (`ffmpeg -loop 1 -i post.png -t 7 -vf format=yuv420p out.mp4`), type the caption, post. If the upload flow cannot be completed in 3 attempts, report `blocked` and move on.
5. Make the deliverable visible in the dashboard: copy the final image/video into `C:\Dolev\Claude OdedTheMapper\public\agent-assets\` (descriptive file name), run `git add public/agent-assets && git commit -m "agent assets" && git push`, and include `"mediaUrl": "/agent-assets/<file>"` and the final caption in the content you report (`outbox_add` for items you created yourself). The "Deliverables" page shows it.
6. Report each result: `outbox_result` `{"id": "...", "status": "published", "externalUrl": "https://..."}` (a published item REQUIRES a real URL). If a post failed: `{"status": "draft", "note": "why"}` so it returns to the queue.

## 2b. Facebook is the main channel (owner, 2026-12-01: work automatically, no approvals, mainly Facebook)
- Daily ceiling is now **4 group posts** (API enforced), still max one post per group per 7 days, so growth comes from MORE GROUPS, not from repeating.
- **Group registry.** `ingest.cjs state` returns `fbGroups.registered` and `fbGroups.notPostedThisWeek`. If fewer than 25 travel groups are registered, spend the first part of the run building it: open `https://www.facebook.com/groups/joins/`, scroll to load the list, filter travel groups (names with טיול, מטיילים, For Travelers, לישראלים, a destination name, backpackers, etc.), and for each new one open its `/about` page, read members and the rules/description, then `intel` `{"agentKey":"community","kind":"fb_group","subject":"<group name>","data":{"url":"https://www.facebook.com/groups/<id>","members":<n>,"promoAllowed":<true|false>,"topic":"<destination or theme>","notes":"<rule that matters>"}}`. `promoAllowed` is false when the text bans promotion, links or ads. Skip groups that are not about travel.
- The cloud Community agent writes one tailored Hebrew post per registered group (content has `group`, `groupUrl`, `promoAllowed`). Publish exactly that text in that group. If `promoAllowed` is false there is no link and no price.
- After publishing, report with `outbox_result` and keep `groupUrl` in the content so the one-per-week rule works.
- Answer every comment on your posts within the run (friendly, short, useful, Hebrew). When someone asks about the app, answer with the real facts and the tracked link only if the group allows links.
- If Facebook shows a warning, rate limit or checkpoint: stop Facebook for the day, report `blocked`, never retry.

## 3. Research job (daily): real partner leads
Goal: find real travel creators and community owners, 3k to 100k followers, Israeli or Hebrew speaking, who post trip content, and who could promote Travi for free access, a code for their audience and commission.
- Instagram: search hashtags such as #טיולים #טיוליםבחול #פראג #יפן #תאילנד #בודפשט, and the Explore tab. Open profiles, read bio, follower count, recent posts, engagement.
- For each good fit: `lead_upsert` `{"name": "...", "channel": "instagram", "handle": "...", "url": "https://www.instagram.com/<handle>/", "audience": "what you saw: followers, topics", "fitScore": 1-100, "notes": "one specific thing about their content to mention in the message"}`. A lead without a real handle or URL is rejected by the API. Add at most 10 new leads per run.
- Also record competitor observations you actually saw (their ads, pricing pages, hooks that got visible traction) with `intel` `{"agentKey": "growth", "kind": "competitor", "subject": "...", "finding": "...", "sourceUrl": "..."}`.

## 4. Outreach job (daily, after the research job)
The cloud runtime writes personal messages into the Outbox (`channel` `instagram_dm` / `facebook_dm` / `tiktok_dm`, kind `outreach`, content has `handle` and `message`). `claim_outbox` for that channel, open the profile, send the message through the platform's own DM, then `outbox_result` published with the profile URL and `lead_status` `{"id": leadId, "status": "contacted"}`. Check replies in the inbox: for every real reply `lead_status` `replied` with a note, answer politely in Hebrew (free access to one country for them, their own code, commission per purchase through `https://travi.odedthemapper.com/?ref=<code>`), and move the lead to `negotiating` or `closed` when they agree. Never promise money up front and never agree to anything legally binding: write "I will come back to you" and log a `proposal` event with `event` for the owner.

## 5. Metrics job (daily evening)
For each item published in the last 14 days (the dashboard "Learning" page lists them): open the URL, read likes, comments, views/saves if visible, then `outbox_metrics` `{"id": "...", "metrics": {"likes": n, "comments": n, "views": n}}`. For each top comment worth answering, answer in Hebrew like a friendly human, short, without pushing the product. Add a `memory` entry (scope `social` or `community`) with what you saw working or not, using only the numbers you read.

## 6. What to report
Every run ends with one `event` of kind `done` (what was verified done) or `blocked` (what stopped it and why), so the dashboard stays honest.
