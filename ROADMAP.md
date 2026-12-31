# V1 Roadmap — Auction House Demo

> Note (31 Dec 2026): historical plan. The Next.js UI (`apps/web`) it describes was removed; the site is the plain HTML pages at the repo root.

> Version 2.0 — complete V1 execution plan (supersedes the phase summary). Target: working demo for the boss review in 20 working days (~123 task hours at 6–7 focused hours a day), solo builder with AI help.
> Read with: `PRD.md` (scope), `ARCHITECTURE.md` (how), `DESIGN_SYSTEM.md` (look), `DATABASE.md`, `SECURITY.md`, `CODE_STYLE.md`, `TESTING.md`, `AGENTS.md`.
> Task IDs (T0.1, T1.2 …) are the unit of work. One task = one change = one check. Mark it done only when its "Done when" passes.

## 1. What V1 is

A working demo of a UK (England) property auction site on a preview link. The golden journey works end to end:

**Seller registers → creates listing → admin approves → buyer registers → buyer bids → late bid extends the clock → auction ends sold → winner pays the "reservation fee (example)" with a Stripe test card → status shows Deposit paid.**

V1 is done when:
- All 9 PRD stories pass their "Done when" and edge cases, in tests and by hand.
- `npm run lint`, `typecheck`, `test`, `build`, `test:e2e` pass, or exceptions are written down.
- WCAG 2.2 AA checks are recorded (axe, keyboard, screen reader, zoom, mobile).
- The 8 docs match the code; "Real examples" in `CODE_STYLE.md` has real paths.
- The preview link works with sample data only, and the report is sent to the boss.

## 2. Ground rules (ponytail cuts)

- Build the smallest thing that fully works. Use the stack already chosen; add no dependency without approval.
- **Not in V1:** CI pipeline, Redis required, email/password reset, file uploads, maps, proxy bids, messaging, dark mode, i18n, analytics, Turborepo, component library, React Query/SWR, WebSockets, separate worker, Docker production image, feature flags, password reset, admin user management.
- Polling (every 5 s) instead of WebSockets. Hosted Stripe Checkout instead of embedded Elements. API scheduler instead of a worker. In-memory rate limits when `REDIS_URL` is unset.
- Never cut: server validation, access checks, reserve-price privacy, bid tests, Stripe test-only guard, keyboard/contrast/labels/focus, fee "example only" labels.
- Boss answers (name, model, fees, brand) go into `PRD.md`/`DESIGN_SYSTEM.md` when they arrive; they do not block the build.
- Every task ends with: its tests pass, `lint` and `typecheck` pass, docs updated if a decision changed, one line added to `PROGRESS.md`.
- Estimates are targets, not promises. If a day slips, use the cut order in section 7; do not drop security or bid rules.

## 3. Schedule (20 working days)

| Days | Phase | Tasks | Exit gate |
| --- | --- | --- | --- |
| 1–2 | P0 Foundations | T0.1–T0.5 | Dev runs; health 200 via web rewrite; checks pass |
| 3–6 | P1 Data, auth, seller listings | T1.1–T1.7 | Stories 2 and 3 pass |
| 7–9 | P2 Admin review + public listings | T2.1–T2.6 | Stories 1 and 4 pass |
| 10–13 | P3 Bidding engine | T3.1–T3.8 | Stories 5 and 6 pass; concurrency green |
| 14 | P4 Auction ending | T4.1–T4.3 | Story 7 passes |
| 15–17 | P5 Stripe test deposit | T5.1–T5.7 | Story 8 passes; golden journey e2e green |
| 18–19 | P6 Quality, accessibility, review | T6.1–T6.6 | All checks green; review findings fixed |
| 20 | P7 Preview + report | T7.1–T7.4 | Preview link works; report sent |

**Critical path:** T0.1 → T0.3 → T1.1 → T1.4 → T1.5 → T2.1 → T2.2 → T3.2 → T4.1 → T5.2 → T5.3 → T5.5 → T5.6 → T6.x → T7.x.

**Milestones:**
- **M1 (end Day 6):** seller can submit a listing; admin can see it.
- **M2 (end Day 9):** public can browse approved listings.
- **M3 (end Day 13):** bidding works with timer extension.
- **M4 (end Day 17):** golden journey works locally with test card.
- **M5 (end Day 20):** preview link + report sent to boss.

## 4. Skills map (use them, do not just list them)

| Phase | Skill | How it is used |
| --- | --- | --- |
| Plan each phase | `writing-plans` | Turn the phase tasks below into a task-by-task plan (files, interfaces, failing test, code, check, commit) just before starting that phase. Save under `docs/superpowers/plans/`. |
| Build | `executing-plans` or `subagent-driven-development` | Work one task at a time; fresh review per task where useful. |
| All code | `test-driven-development` | Failing test first for bid rules, permissions, money, state changes. |
| All decisions | `ponytail` | Smallest complete change; no unasked features or dependencies. |
| Every UI task | `frontend-design` + `DESIGN_SYSTEM.md` | Subject-specific moves; lot plate and saleroom clock; no generic AI design tells. |
| Failures | `systematic-debugging` | Reproduce, find the cause, fix it once. No guessing. |
| Before each phase gate | `verification-before-completion` | Run the checks, read the output; report only what passed. |
| After each task / phase | `requesting-code-review` + `code-review-and-quality` | Review the diff against PRD and security rules. Use `receiving-code-review` on feedback. |
| P6 | `impeccable` | Critique and polish UI (hierarchy, type, spacing, states, copy). Scripts in `.agents/skills/impeccable/scripts/` (`impeccable.cmd` on Windows). |
| P6 | `web-design-guidelines` | Audit UI files against bundled guidelines; fix `file:line` findings. |
| P6 | `playwright-automation`, `ai-qa-review` | Stable e2e tests; review test quality and gaps. |
| P7 | `api-testing` | Smoke-check the preview API (status codes, headers, auth). |
| Skills not used | `research-deep`, `council`, `brainstorming` | Research and scope are settled; no new decision needs a council. |

## 5. Work breakdown

Format: **Task — estimate · depends on**. "Files" are the main paths. "Done when" lists the checks. All API tests are in `apps/api/test/`, web unit tests next to components, e2e in `apps/web/tests/e2e/`.

### Phase 0 — Foundations (10 h)

**T0.1 Monorepo scaffold** — 2 h · none
- Create npm workspaces: `apps/web` (Next.js App Router + TS), `apps/api` (NestJS + TS), `packages/contracts`. Move the 9 docs to repo root. Node pin in `.nvmrc`/`engines`. `.gitignore`.
- Files: `package.json`, `apps/web/**`, `apps/api/**`, `packages/contracts/src/index.ts`.
- Done when: `npm run build` builds both apps; `http://localhost:3000` shows the Next.js page; API starts.

**T0.2 Tooling and root scripts** — 2 h · T0.1
- ESLint 9 flat config, Prettier, Vitest (web), Jest (api), Playwright; root scripts exactly as in `TESTING.md` and `AGENTS.md`.
- Files: `eslint.config.mjs`, `.prettierrc`, `apps/web/vitest.config.ts`, `apps/api/jest.config.ts`, `playwright.config.ts`, root `package.json`.
- Done when: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` run and pass on the empty scaffold; `npm run test:e2e` runs one placeholder test.

**T0.3 Local services and API wiring** — 2 h · T0.1
- `docker-compose.yml` (postgres:16, optional redis:7), `.env.example` with names only from `SECURITY.md`, API config validation, global prefix `/api/v1`, `GET /api/v1/health`, Next.js rewrite `/api/*` → `API_URL`, security headers, origin check middleware, cookie parser, raw body for the Stripe webhook path.
- Files: `docker-compose.yml`, `.env.example`, `apps/api/src/main.ts`, `apps/api/src/app.module.ts`, `apps/api/src/health/**`, `apps/web/next.config.ts`.
- Done when: `curl localhost:3000/api/v1/health` returns 200 JSON via the rewrite; a cross-origin POST to the API returns 403; tests for both pass.

**T0.4 Design tokens and UI primitives** — 3 h · T0.1
- `tokens.css` with every token from `DESIGN_SYSTEM.md` v2.0; load Newsreader + Public Sans with `next/font/google`; root layout with Header, Footer, skip link, focus ring; primitives: Button, Input/Select/TextArea with label/help/error, LotPlate, StatusStamp.
- Files: `apps/web/src/styles/tokens.css`, `apps/web/src/app/layout.tsx`, `apps/web/src/components/ui/*`.
- Done when: a `/style-check` dev page shows every primitive in all states; keyboard focus visible; `npm run build` passes; visual check at 320 px and 1280 px done.

**T0.5 Docs sync** — 1 h · T0.2, T0.4
- Add real paths and snippets to "Real examples" in `CODE_STYLE.md`; create `PROGRESS.md`; fix any doc that names a different command or path.
- Done when: `CODE_STYLE.md` has no "target pattern" placeholders; commands in `AGENTS.md` exist; `PROGRESS.md` has the P0 entry.

### Phase 1 — Data, accounts, seller listings (22 h)

**T1.1 Prisma schema, migration, indexes** — 3 h · T0.3
- Full schema from `DATABASE.md`; initial migration; raw SQL in a migration for the partial unique index (`bids_one_leading_per_auction`) and lower(email) uniqueness; CHECK constraints.
- Files: `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/**`.
- Done when: `npx prisma migrate dev` applies on a clean dev database; `migrate deploy` applies on `auction_demo_test`; a test inserts two LEADING bids and Postgres rejects the second.

**T1.2 Seed and test factories** — 2 h · T1.1
- Seed: admin from env, 2 sellers, 3 buyers, 6–8 listings across Upcoming/Live/Ended (one reserve-not-met, one sold), sample image URLs from an allowlist; refuses when `NODE_ENV=production`; idempotent. Factories for API tests.
- Files: `apps/api/prisma/seed.ts`, `apps/api/test/factories/*`.
- Done when: running `npm run db:seed` twice gives the same counts; factories create each entity; seed test passes.

**T1.3 API foundation** — 3 h · T1.1
- `DomainError` + global exception filter (error shape from `ARCHITECTURE.md`), Zod validation pipe, request-id logging (no secrets/PII), auth guard/decorators (`@Public`, `@Roles`), ownership helpers, Prisma service, injectable clock, Throttler config with env-overridable limits.
- Files: `apps/api/src/common/**`.
- Done when: tests for error shape, unknown-field stripping, 429 after limit, request id in logs, clock injection pass.

**T1.4 Auth module** — 4 h · T1.3
- Register (BUYER/SELLER only; email lowercased unique; password 10–200 + common-password reject), login (generic error, dummy hash timing), logout, `/me`; Argon2id (bcrypt cost 12 fallback only with recorded exception); session token 256-bit, SHA-256 hash in `sessions`, cookie `ahd_session` HttpOnly SameSite=Lax (Secure on preview), 7-day expiry, rotate on login.
- Files: `apps/api/src/auth/**`, `apps/api/src/users/**`.
- Done when: auth integration tests pass (register, duplicate 409, weak password, wrong login 401, revoked/expired 401, cookie flags, admin signup blocked, login rate limit 429); `argon2` installs on Windows (else record exception).

**T1.5 Listings module API** — 4 h · T1.4
- Seller creates draft, edits own DRAFT/REJECTED listing, submits for review; seller list/detail own; validation from PRD story 3 (money, reserve ≥ starting, step £100–£10,000, dates, 1–30 day auction, https image URL no `.svg`, max 10 images, postcode, sample image fallback); images stored in `listing_images`.
- Files: `apps/api/src/listings/**`, `packages/contracts/src/listings.ts`.
- Done when: integration tests pass for valid create/update/submit, each validation rule, owner-only access, 409 edit while PENDING_REVIEW/PUBLISHED, reserve present for owner/admin and absent for buyer/visitor.

**T1.6 Auth UI** — 2 h · T0.4, T1.4
- Register page (role choice Seller/Buyer, clear copy), login, logout, account menu, route guards for `/seller/*`, `/buyer/*`, `/admin/*`, 403 page, "return to page" after login.
- Files: `apps/web/src/app/(auth)/**`, `apps/web/src/lib/session.ts`, middleware/guard helpers.
- Done when: Playwright tests register seller → dashboard; logout; buyer blocked from `/seller`; signed-out redirected to login; axe zero serious/critical on auth pages.

**T1.7 Seller dashboard + listing form** — 4 h · T1.5, T1.6
- Dashboard (own listings, status stamps, rejection reason, empty state with "Create your first listing"); listing form with all fields, help text, error summary + field errors, money inputs in pounds, sample image option, image URL list, save draft, submit for review, edit blocked state.
- Files: `apps/web/src/app/(seller)/**`, `apps/web/src/components/features/listing-form.tsx`, `apps/web/src/lib/format.ts`.
- Done when: Playwright covers create draft → submit → see In review; invalid submit shows field errors with text and keeps values; empty state; axe passes; keyboard-only form completion works.

### Phase 2 — Admin review and public listings (18 h)

**T2.1 Admin module API** — 3 h · T1.5
- Pending queue (newest first), listing detail with seller, approve (create `auctions` row SCHEDULED with copied prices and lot number, listing PUBLISHED, audit entry in same transaction), reject (reason required, REJECTED, audit), conflict on already-decided (409), all auctions + bids, audit log read with filter (max 200/page).
- Files: `apps/api/src/admin/**`, `apps/api/src/audit/**`, `apps/api/src/auctions/auctions.service.ts`.
- Done when: integration tests pass: role matrix on every admin route, approve creates auction + audit in one tx, reject without reason 400, double decide 409, audit read admin-only.

**T2.2 Auction state + lot numbers + server time** — 2 h · T2.1
- `AuctionsService` transitions: SCHEDULED→LIVE at `start_at`; lazy evaluation on read; scheduler placeholder for end; lot number assigned sequentially on approval (`MAX(lot_number)+1` inside the approval transaction; unique constraint); `GET /api/v1/time` or `serverNow` in payloads for the clock.
- Files: `apps/api/src/auctions/**`, `apps/api/src/common/clock.ts`.
- Done when: unit tests for transitions and lot numbering; a listing with past `start_at` shows Live on read; no duplicate lot number under parallel approvals.

**T2.3 Admin UI** — 3 h · T2.1, T1.6
- Queue table, listing review page, Approve/Reject dialog (reason required), auctions + bids view, audit log table with action/date filter, empty states.
- Files: `apps/web/src/app/(admin)/**`, `apps/web/src/components/features/admin-*`.
- Done when: Playwright: admin approves a listing → it becomes Upcoming in the public list; rejects another with reason → seller sees reason; audit page shows both; buyer gets 403.

**T2.4 Public listings API** — 3 h · T2.2
- Public list (PUBLISHED only; default excludes ended? show Live + Upcoming, `status=ended` filter shows ended), filters (q on title/town/postcode, type, min beds, min/max guide price, status), sorts (ending soonest, guide price asc, newest), pagination; public detail (no reserve, no seller email, no drafts); auction summary (current bid, bid count, reserve_met, auction status, start/end, serverNow, lot number).
- Files: `apps/api/src/listings/listings.public.controller.ts`, `apps/api/src/auctions/**`, `packages/contracts/src/public.ts`.
- Done when: integration tests for filters, sorts, pagination, empty result, hidden statuses 404, forbidden fields never present (JSON scan), capped page size 24.

**T2.5 Public UI — home, listings, property detail** — 5 h · T0.4, T2.4
- Home: saleroom opening (serif statement, search, live strip of 3 lots ending soonest), Upcoming, 3-step "How bidding works", fee/demo notice. Listings: catalogue grid with cards (LotPlate, StatusStamp, SaleroomClock, guide price, fee line), filters desktop + mobile sheet, chips, sort, result count, pagination, empty state with Clear filters, URL state. Detail: gallery, address, stamp + clock, SaleParticulars, description, material info, fee notice, bid history area (placeholder until T3.7), bid panel shell, auction rules.
- Files: `apps/web/src/app/page.tsx`, `apps/web/src/app/listings/**`, `apps/web/src/components/features/listing-card.tsx`, `saleroom-clock.tsx`, `filters*.tsx`.
- Done when: Playwright story 1 flows (search, filter, sort, empty, detail, ended); URL deep link works after refresh; 320 px no horizontal scroll; axe passes; screenshot review against `DESIGN_SYSTEM.md`.

**T2.6 Sample content and copy pass** — 2 h · T2.5
- Original sample listings text (no iamsold copy/photos), placeholder legal pages marked, fee line everywhere, "Demo only" footer line, consistent sentence-case labels.
- Files: `apps/api/prisma/seed.ts`, `apps/web/src/app/(marketing)/**`.
- Done when: seed has Upcoming + Live + Ended examples; no placeholder text like lorem ipsum; no fake stats/badges; visual check at 3 widths.

### Phase 3 — Bidding engine (22 h)

**T3.1 Bid domain rules (tests first)** — 3 h · T1.3
- Pure functions: minimum acceptable bid (starting bid or current + step), step grid check, late extension (bid within 120 s → new end = bid time + 120 s, reset, no cap), fee calc (5% min 600000 pence, round half up to penny), bidder mask, reserve-met check, allowed bid bounds.
- Files: `packages/contracts/src/bidding.ts`, `apps/api/src/bids/bid-rules.ts` + `.spec.ts`.
- Done when: unit tests cover the boundary set in `TESTING.md` (start, min, off-grid, ±1 ms around 120 s window and end time, fee examples 20k/100k/100001, mask).

**T3.2 placeBid service (transaction)** — 5 h · T3.1, T2.2
- In one transaction: `SELECT ... FOR UPDATE` auction row; checks in order (auth handled by guard; role BUYER; not listing seller; auction LIVE; now < end_at; amount valid); insert bid LEADING, mark older LEADING OUTBID, update `current_bid_pence`, `reserve_met`, extension fields; audit row.
- Files: `apps/api/src/bids/bids.service.ts`, `apps/api/src/bids/bids.controller.ts`.
- Done when: integration tests pass: valid bids, every rejection code/message, previous outbid, extension + counter, seller/admin/visitor access, reserve never leaked; two parallel bids → one success/one 409 and one LEADING row; invariant `current_bid_pence` = highest LEADING.

**T3.3 Bid API surface + rate limiting** — 2 h · T3.2
- `POST /api/v1/auctions/:id/bids`, GET auction summary/bid history (last 50, masked names), buyer's bids in `/me/bids`; 30 bids/min per user; error details include new `minimumBidPence`.
- Files: `apps/api/src/bids/**`, `packages/contracts/src/bids.ts`.
- Done when: HTTP tests for 201/400/401/403/409/429 and error shape; history hides emails; buyer dashboard API returns own bids only.

**T3.4 Buyer dashboard UI** — 2 h · T1.6, T3.3
- List of auctions the buyer bid on with status words (Leading, Outbid, Won, Lost, Deposit paid) and next action; empty state; link to property.
- Files: `apps/web/src/app/(buyer)/**`.
- Done when: Playwright: new buyer sees empty state; after bidding sees Leading; after outbid sees Outbid + new minimum.

**T3.5 Bid panel UI** — 4 h · T0.4, T3.3, T2.5
- Bidding slip: fee line, min bid, amount input with −/+ step buttons (44 px), confirm dialog (amount, example fee, total if won, 3 rules), server errors with new minimum, success banner "You are the leading bidder", polling every 5 s without losing typed value, SaleroomClock extension notice, bid history table with Leading mark.
- Files: `apps/web/src/components/features/bid-panel.tsx`, `confirm-bid-dialog.tsx`, `bid-history.tsx`.
- Done when: Playwright story 6 UI flows: valid bid, below-minimum error, off-grid error, outbid refresh, extension notice, history update; axe passes; dialog focus trap and return focus verified.

**T3.6 Mobile bid bar + sheet** — 2 h · T3.5
- Sticky bottom bar under 768 px opening bottom-sheet dialog; bottom padding so focused elements are never hidden; 44 px targets; check at 320 px.
- Files: `apps/web/src/components/features/bid-panel.tsx`, `mobile-bid-bar.tsx`.
- Done when: Playwright at 375 px and 320 px: place a bid from the sheet; keyboard focus never obscured; axe passes.

**T3.7 Public bid history and refresh** — 2 h · T3.5
- Detail page polling/refresh of current bid, clock, reserve-met stamp and history; "No bids yet — be the first at £X" state.
- Files: `apps/web/src/components/features/auction-live.tsx`.
- Done when: two browser contexts: bidder A sees A leading, bidder B outbids, A's page updates within 5 s without losing typed text; empty state correct.

**T3.8 Concurrency and invariant test pack** — 2 h · T3.2
- Re-run parallel bid tests with more cases (three parallel bids, bid at end − 1 ms, bid racing end in P4, two auctions at once); document the lock order; add a helper to assert the invariant after each test.
- Files: `apps/api/test/bids.concurrent.spec.ts`.
- Done when: pack passes 10 runs in a row without flakes.

### Phase 4 — Auction ending (8 h)

**T4.1 End logic** — 3 h · T3.2
- In one transaction with the auction row lock: if LIVE and now ≥ end_at → if highest bid exists and ≥ reserve: ENDED_SOLD, set winner and listing status; else ENDED_UNSOLD; `ended_at`; audit row. Idempotent if already ended.
- Files: `apps/api/src/auctions/auctions.service.ts` + `.spec.ts`.
- Done when: tests for sold, unsold (no bids), reserve equal/below/above, bid at/after end rejected, bid racing end safe, double end job idempotent.

**T4.2 Scheduler and lazy finalisation** — 2 h · T4.1
- Interval every 30 s (NestJS scheduler) finds SCHEDULED due → LIVE and LIVE past end → finalise, one at a time, errors logged, overlap guard; lazy finalisation on any auction read.
- Files: `apps/api/src/auctions/auction-scheduler.service.ts`.
- Done when: tests with injected clock: due auctions transition; a missed run is fixed on next read; job failure does not crash the API; lot ends exactly once.

**T4.3 Result UI** — 3 h · T4.1, T3.5
- Ended page: Sold / Unsold stamp, winning amount if sold, bidding controls hidden, clock shows Ended; seller dashboard shows result; winner sees "Pay reservation fee" button placeholder (wired in P5); non-winner no button; buyer status Won/Lost.
- Files: `apps/web/src/components/features/auction-result.tsx`, buyer/seller pages.
- Done when: Playwright: auction ends sold → winner sees pay button, other buyer does not; unsold shows correctly; axe passes.

### Phase 5 — Stripe test deposit (17 h)

**T5.1 Payment domain and service** — 3 h · T4.1
- Fee = 4.8% of winning bid, min 600000 pence, round half up; one payment per auction (PENDING on winner's first checkout attempt); checkout window = `ended_at` + 24 h; expiry job marks PENDING → EXPIRED; 410 after deadline; startup guard refuses any `sk_` key not starting `sk_test_`.
- Files: `apps/api/src/payments/payments.service.ts`, `payments.fee.spec.ts`.
- Done when: unit tests for fee/rounding/min; integration tests: only winner can create; non-winner/other user 403/404; expired → 410; second record blocked by unique constraint; live key guard test.

**T5.2 Stripe Checkout session** — 3 h · T5.1
- Create Checkout Session in test mode, server-computed amount, line item "Buyer reservation fee (example) — test mode", metadata payment/auction ids, success/cancel URLs, store session id, reuse an open PENDING session or create a new one after cancel; Stripe client is injectable/mockable.
- Files: `apps/api/src/payments/stripe/stripe.service.ts`, `payments.controller.ts`.
- Done when: integration tests with mocked Stripe assert amount/label/success URL/amount never taken from client; manual run with test keys creates a session and shows Stripe page.

**T5.3 Stripe webhook** — 3 h · T5.2
- Raw body route, `stripe-signature` verify, `checkout.session.completed` → PAID (once, idempotent, audit row), unknown session ignored safely, invalid signature 400, wrong amount/session state rejected; route marked `@Public` but verified by signature.
- Files: `apps/api/src/payments/stripe/stripe-webhook.controller.ts`.
- Done when: tests for valid, invalid signature, duplicate, unknown session, mismatched amount; a payment can only become PAID from the verified webhook.

**T5.4 Expiry job and retry rules** — 2 h · T5.1
- Scheduler marks expired payments; checkout after 24 h → 410; cancelled/declined PENDING can retry before deadline; auction UI shows "Winner did not pay deposit (demo)" after expiry.
- Files: `apps/api/src/payments/**`, `apps/api/src/payments/payments.spec.ts`.
- Done when: tests with injected clock: 24 h − 1 s allowed, 24 h and after → 410 and EXPIRED; retry after cancel works.

**T5.5 Payment UI** — 4 h · T4.3, T5.2
- Fee summary in bid panel and payment page (example label), winner-only "Pay reservation fee" button, redirect to Checkout, return page states (processing/refresh until PAID, paid, cancelled retry, declined message retry, expired), "Deposit paid" banner, fee notice on detail page already present.
- Files: `apps/web/src/components/features/payment-panel.tsx`, `apps/web/src/app/(buyer)/payments/**`.
- Done when: Playwright with test cards: 4242 → Deposit paid; 4000 0000 0000 0002 → declined message + retry; cancel → PENDING + retry; non-winner cannot open payment page; axe passes.

**T5.6 Golden journey e2e** — 2 h · T5.5, T2.3, T3.5
- One Playwright test: seller register → listing → admin approve (set auction live via test helper) → buyer 1 register + bid → buyer 2 outbids → buyer 1 bids in last 2 min → extended → end sold → buyer 1 pays 4242 → Deposit paid.
- Files: `apps/web/tests/e2e/golden-journey.spec.ts`.
- Done when: test passes on a clean seeded database; runs reliably three times in a row; no fixed sleeps, uses waits.

**T5.7 Stripe webhook for local/preview + docs** — 0.5 h · T5.3
- Document the webhook setup (Stripe CLI local forwarding or preview endpoint), add test-mode setup steps to `PROGRESS.md`/report notes; verify the guard against live keys in the preview env.
- Done when: webhook test succeeds through forwarding (or a documented integration test if Stripe CLI is not available); env names match `.env.example`.

### Phase 6 — Quality, accessibility and hardening (16 h)

**T6.1 Full checks and mutation spot-checks** — 3 h · P5
- Run `lint`, `typecheck`, `test`, `build`, `test:e2e`; mutate: extension window 120→0, reserve comparison ≥→>, seller-cannot-bid check removed, fee minimum removed, non-winner checkout check removed — each must fail a test; record results.
- Done when: all checks green; each mutation caught; results written in `PROGRESS.md`.

**T6.2 WCAG 2.2 AA pass** — 4 h · P5
- axe on every main page (zero serious/critical), keyboard-only golden journey, screen-reader check of countdown milestones and bid dialog, 400% zoom, 320 px, focus not obscured under sticky bar, error messages with text; fix findings.
- Done when: checklist recorded in `PROGRESS.md`; no open serious/critical axe issues; keyboard-only journey completes.

**T6.3 Design review with skills** — 3 h · P5
- Read `impeccable` references for critique/polish and run the review; run `web-design-guidelines` on UI files; apply `frontend-design` checks (one bold move, no generic tells, copy clarity); fix findings.
- Done when: findings list with fixes in `PROGRESS.md`; `DESIGN_SYSTEM.md` updated if a token/component changed.

**T6.4 Security pass** — 2 h · P5
- Header check, origin check, rate limits, secret scan (`git grep` for keys + lockfile check), IDOR sweep of every id route, error responses leak nothing, reserve price absent in all public/buyer JSON, admin guard checks, Stripe live-key guard.
- Done when: checklist recorded; any finding fixed or written as an accepted demo limit.

**T6.5 Copy, honesty and doc sync** — 2 h · P5
- Plain English pass, "Example only — not final" everywhere the fee appears, placeholder legal links marked, no fake stats/logos, README/PROGRESS updated, docs and code agree.
- Done when: grep finds no unlabelled example fee; docs updated; `AGENTS.md` commands match.

**T6.6 Independent review** — 2 h · T6.1–T6.5
- Fresh reviewer (subagent) reads the diff, PRD and tests; reports gaps by severity; fix critical/major; record minor as follow-ups.
- Done when: review report saved; no open critical finding.

### Phase 7 — Preview, report, boss review (10 h)

**T7.1 Preview deploy** — 4 h · P6
- Choose host + managed Postgres; check live prices; deploy web + API; set secrets in host settings; run `prisma migrate deploy` + seed (sample data only); configure Stripe test webhook to the preview URL; verify `sk_test_` guard; smoke-test the golden journey on the preview link.
- Done when: golden journey passes on the preview URL; no live keys; seed data only; costs documented.

**T7.2 Backup and restore check** — 1 h · T7.1
- Check the plan's backup settings; run one test restore into a separate database; record steps.
- Done when: restore tested and recorded in the report.

**T7.3 Report to the boss** — 3 h · T7.1, T7.2
- Write: what works (with link), what is missing (real payments, email, AML/identity, legal pages, uploads), assumptions (name, model, fees, brand), costs, security/legal duties before launch, decisions needed, next steps.
- Done when: report file exists and matches what is on the preview.

**T7.4 Send and capture feedback** — 2 h · T7.3
- Send link + report; record boss feedback in `PRD.md` (Open questions) and `PROGRESS.md`; update roadmap for any next version.
- Done when: feedback is written down; V1 closed.

## 6. Per-task workflow (what "done" means every time)

1. Read the task and the docs it touches; state assumptions.
2. Write the failing test first where behaviour is involved.
3. Make the smallest complete change (ponytail); no extra features.
4. Run the task's checks, then `lint` and `typecheck`; fix the cause.
5. Update docs if a decision changed; add a `PROGRESS.md` line.
6. Report: what changed, what passed, what was not run.

## 7. Cut order if time slips

Cut from the top (least harmful first), never touching security or bid rules:

1. Audit log viewer UI (keep log writes) — save 1–2 h.
2. Admin bids view extras — save 1 h.
3. EPC field and some listing form fields (keep required PRD ones) — save 1 h.
4. Bid history beyond last 20 on mobile — save 1 h.
5. Seller dashboard filters (keep the plain list) — save 1 h.
6. Polish items from `impeccable` that are not accessibility issues — save 1–2 h.
7. Extra e2e browser projects (keep Chromium + mobile Chromium) — save 1–2 h.

Do not cut: golden journey e2e, concurrency tests, access matrix, reserve privacy, WCAG fixes, Stripe test guard, preview smoke test, report.

## 8. Risks and responses

| Risk | Likelihood | Response |
| --- | --- | --- |
| Task estimates slip | High | Use cut order weekly; protect P5 and P6 |
| Stripe webhook hard to test locally | Medium | Injectable Stripe client + signed test payloads; Stripe CLI forwarding if available |
| Windows native build fails for Argon2 | Low | Fallback bcrypt cost 12, record exception in `SECURITY.md`/`CODE_STYLE.md` |
| Next.js/NestJS breaking change | Low | Pin exact versions at scaffold; no upgrades mid-build |
| Docker not available on the machine | Medium | Fallback to a local PostgreSQL install or a free managed Postgres for dev; record it |
| Boss changes scope mid-build | Medium | Write the request in the report backlog; do not change V1 without updating PRD and schedule |
| Accessibility issues found late | Low | axe from P2 onward; keyboard check each UI task |
| Design drifts from tokens | Medium | Tokens-only rule, visual check per UI task, P6 `impeccable` + guidelines audit |

## 9. Tracking

- `PROGRESS.md`: date, current phase, tasks done, blockers, next task, check results.
- Update this roadmap when a phase changes; tell the user what changed and why.
- No production launch in V1. Items after the boss review become a new plan.
