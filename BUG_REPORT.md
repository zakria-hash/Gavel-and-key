# Gavel & Key — Independent QA Audit (BUG_REPORT)

- Date: 31 December 2026
- Commit audited: `c8ecdab` (main, clean working tree)
- Status: all 15 bugs in this report were fixed after the audit. This file is the audit record.
- Mode: READ-ONLY. No source file was edited during the audit. Only this report was created.
- Method: full read of the logic files, targeted scan of the rest, real HTTP calls, real browser (Chromium) session, and the project's own test commands.

---

## FINAL REPORT (summary first)

1. **Total unique bugs: 15 — 6 CONFIRMED, 9 SUSPECTED.**
2. **By severity (all):** Critical 2 · High 1 · Medium 4 · Low 8.
   **CONFIRMED only:** Critical 2 · High 1 · Medium 2 · Low 1.
3. **By category (all):** A 0 · B 2 · C 2 · D 4 · E 2 · F 3 · G 1 · H 0 · Browser 1.
   (A syntax, B runtime, C logic, D async/race, E data/API, F security, G UI/UX, H quality.)
4. **Files reviewed:** 41 read line-by-line, 1 partly read, 27 scanned only (of 69 code files). See "NOT TESTED / NOT FULLY REVIEWED".
5. **Features tested:** 13 of 15 have a PASS result (browser and/or real HTTP journey); 2 were not fully tested. See FEATURE LIST.
6. **Tool results:** lint 0 errors; typecheck 0 errors; tests 25/25 pass (run 3 times); build exit 0; `node check.js` pass; `npm run smoke` SMOKE PASSED (19 steps); `npm audit` 4 high advisories (dev-only Prisma tooling chain, see below); no fresh `npm install` run.
7. **Most dangerous:** see TOP 10.
8. **Honest confidence:** this audit is strong on server logic and the main HTTP journey. It is weak on Stripe, real email, real-clock expiry, deep browser interaction (double-click, two windows, keyboard/a11y), CSS/layout visuals, and the 27 scanned-only files.

---

## PHASE 0 — RECONNAISSANCE

### Stack

- **Site:** 29 plain HTML pages at repo root + `app.js` (2,720 lines) + `site.css` (674 lines). No build step. Header/footer injected by `app.js` `layout()`.
- **Site server:** `scripts/serve-site.mjs` (Node http), port 3000, serves static files and proxies `/api/*` to the API. Security headers + CSP set there.
- **API:** NestJS 11 + TypeScript, `apps/api/src`, base path `/api/v1`. Global exception filter (error shape `{ error: { code, message, fields?, details? } }`), origin check middleware, security headers, in-memory rate limit, session middleware.
- **DB:** PostgreSQL (embedded-postgres on 127.0.0.1:54329 via `scripts/pg.mjs`; or Docker compose), Prisma 6.19.3, migrations 0001–0005, seed 26 lots.
- **Shared rules:** `packages/contracts/src/index.ts` (Zod 4 schemas, money/bid/auto-bid/SDLT/password rules, DTO types).
- **Auth:** bcryptjs cost 12; random 32-byte token, stored SHA-256 hashed; cookie `ahd_session` HttpOnly, SameSite=Lax, Secure only on https/production, 7 days.
- **Payments:** Stripe SDK 23 (test keys only; refuses `sk_live_`); demo test checkout `POST /payments/:id/mock-confirm` when no Stripe key.
- **Email:** demo outbox table `email_outbox`; optional Resend HTTP call when `RESEND_API_KEY` is set.
- **Uploads:** raw-body upload to `apps/api/uploads` (or `UPLOAD_DIR`), type sniffed from magic bytes, served at `/api/v1/files/:name`.
- **Package manager:** npm 11.20.0 workspaces; Node v26.13.0 (`.nvmrc`, engines ≥22).
- **Scripts:** `dev`, `serve:site`, `build`, `lint`, `typecheck`, `test` (vitest + `node check.js`), `test:api`, `db:up`, `db:migrate`, `db:seed`, `db:reset`, `smoke`.

### Environment variables (from `.env.example` and code)

`DATABASE_URL`, `TEST_DATABASE_URL` (unused by code), `API_PORT`, `API_HOST`, `API_URL`, `WEB_URL`, `NODE_ENV`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (unused by code), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `REGISTER_RATE_LIMIT_PER_HOUR`, `RESEND_API_KEY`, `EMAIL_FROM`, `UPLOAD_DIR`, `TRUST_PROXY`, `ALLOW_DEMO_SEED`, `ALLOW_DEMO_CHECKOUT`, `SITE_PORT`, `SITE_HOST`, `DISABLE_SCHEDULER` (code only).

### API routes (from controllers)

| Method + path (under `/api/v1`) | Auth | Purpose |
| --- | --- | --- |
| `GET /health`, `GET /time` | public | health, server clock |
| `POST /auth/register`, `POST /auth/login`, `POST /auth/logout` | public | auth |
| `POST /auth/forgot-password`, `POST /auth/reset-password` | public | password reset |
| `GET /auth/me` | user | current user |
| `GET /listings`, `GET /listings/:id` | public | catalogue, lot |
| `GET/POST /seller/listings`, `GET/PUT /seller/listings/:id`, `POST /seller/listings/:id/submit` | SELLER/AGENCY | seller workflow |
| `GET /admin/listings`, `GET /admin/listings/:id`, `POST /admin/listings/:id/approve`, `POST /admin/listings/:id/reject`, `GET /admin/audit`, `GET /admin/emails` | ADMIN | staff |
| `POST /auctions/:id/bids`, `PUT/DELETE/GET /auctions/:id/auto-bid`, `POST /auctions/:id/buy-now` | BUYER | bidding |
| `GET /me/bids` | user | buyer dashboard |
| `POST /payments/stripe/webhook` | signature | Stripe |
| `POST /payments/checkout/:auctionId`, `GET /payments/auction/:auctionId`, `GET /payments/:id`, `POST /payments/:id/mock-confirm` | user | payments |
| `POST /listings/:id/watch`, `DELETE /listings/:id/watch`, `POST /listings/:id/bid-registration` | user / BUYER | watch + bidder check |
| `GET /me/watchlist`, `GET /me/watchlist/ids`, `GET /me/registrations` | user | buyer dashboard data |
| `POST /enquiries` | public (rate limited) | viewing/valuation/contact |
| `GET /admin/enquiries`, `POST /admin/enquiries/:id/handle` | ADMIN | staff |
| `POST /uploads?kind=image|document`, `GET /files/:name` | SELLER/AGENCY / public | files |

### CODE FILE COVERAGE CHECKLIST (69 files)

Method key: **FULL** = read line-by-line; **PART** = partly read; **SCAN** = grep/structure scan + automated checks (not line-by-line).

| # | File | Lines | Purpose | Depends on | Status | Result |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `app.js` | 2720 | Site script: layout, API client, all page features | fetch, DOM | [x] FULL | checked, 3 suspected (S-01, S-02, S-07) |
| 2 | `site.css` | 674 | Site styles | — | [x] SCAN | checked, 0 bugs found |
| 3 | `check.js` | 63 | Self-check of site maths | app.js | [x] FULL | checked, 0 bugs found |
| 4 | `about.html` | 106 | About page | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 5 | `acceptable-use.html` | 57 | Policy page | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 6 | `account.html` | 157 | Login, register, reset, dashboard | app.js, site.css | [x] FULL | checked, 0 bugs found |
| 7 | `admin.html` | 31 | Staff panel shell | app.js, site.css | [x] FULL | checked, 0 bugs found |
| 8 | `agency.html` | 81 | Agency login/register | app.js, site.css | [x] FULL | checked, 0 bugs found |
| 9 | `auctions.html` | 66 | Catalogue + filters | app.js, app.css | [x] FULL | checked, 0 bugs found |
| 10 | `bidder-code.html` | 67 | Policy page | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 11 | `buying.html` | 133 | Buyer guide | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 12 | `calendar.html` | 66 | Auction calendar | app.js, site.css | [x] FULL | checked, 0 bugs found |
| 13 | `client-money.html` | 59 | Policy page | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 14 | `complaints.html` | 57 | Policy page | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 15 | `contact.html` | 69 | Contact form + fraud warning | app.js, site.css | [x] FULL | checked, 0 bugs found |
| 16 | `cookies.html` | 63 | Policy page | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 17 | `disclosures.html` | 60 | Policy page | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 18 | `faq.html` | 54 | FAQ page | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 19 | `fees.html` | 74 | Fee calculator + SDLT form | app.js, site.css | [x] FULL | checked, 0 bugs found |
| 20 | `glossary.html` | 55 | Glossary | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 21 | `how-it-works.html` | 78 | Guide page | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 22 | `index.html` | 116 | Home page | app.js, site.css | [x] FULL | checked, 1 suspected (S-09) |
| 23 | `insights.html` | 55 | Articles page | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 24 | `market.html` | 102 | Market data + mortgage calculator | app.js, site.css | [x] FULL | checked, 0 bugs found |
| 25 | `partners.html` | 83 | Agency partner pitch | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 26 | `privacy.html` | 64 | Policy page | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 27 | `property.html` | 21 | Lot page shell | app.js, site.css | [x] FULL | checked, 0 bugs found |
| 28 | `results.html` | 57 | Past results | app.js, site.css | [x] FULL | checked, 0 bugs found |
| 29 | `sell.html` | 142 | Listing form | app.js, site.css | [x] FULL | checked, 0 bugs found |
| 30 | `selling.html` | 141 | Seller guide | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 31 | `terms.html` | 78 | Policy page | app.js, site.css | [x] SCAN | checked, 0 bugs found |
| 32 | `valuation.html` | 70 | Valuation request form | app.js, site.css | [x] PART | checked, 0 bugs found |
| 33 | `packages/contracts/src/index.ts` | 687 | Shared rules + schemas + DTOs | zod | [x] FULL | checked, 0 bugs found |
| 34 | `apps/api/src/main.ts` | 93 | Bootstrap, middleware, listeners | Nest, express, dotenv | [x] FULL | checked, 1 suspected (S-03) |
| 35 | `apps/api/src/app.module.ts` | 71 | Module wiring, health/time | controllers/services | [x] FULL | checked, 0 bugs found |
| 36 | `apps/api/src/common/http.ts` | 145 | parse/role/cookie/rate limit/headers/origin | crypto, zod, errors | [x] FULL | checked, 1 confirmed (part of BUG-005) |
| 37 | `apps/api/src/common/errors.ts` | 74 | DomainError + global filter | Nest | [x] FULL | checked, 0 bugs found |
| 38 | `apps/api/src/common/dto.ts` | 195 | Response mappers | Prisma, contracts | [x] FULL | checked, 0 bugs found |
| 39 | `apps/api/src/auth.controller.ts` | 74 | Auth routes | AuthService | [x] FULL | checked, 1 suspected (S-06) |
| 40 | `apps/api/src/auth.service.ts` | 168 | Register/login/reset/sessions | bcryptjs, Prisma, Email | [x] FULL | checked, 2 confirmed (BUG-002, BUG-005) |
| 41 | `apps/api/src/listings.controller.ts` | 53 | Listing routes | ListingsService | [x] FULL | checked, 0 bugs found |
| 42 | `apps/api/src/listings.service.ts` | 250 | Listing CRUD/submit/public queries | Prisma, Auctions, contracts | [x] FULL | checked, 0 bugs found |
| 43 | `apps/api/src/auctions.service.ts` | 235 | State machine, finalise, approve/reject | Prisma, audit, email | [x] FULL | checked, 1 suspected (S-04) |
| 44 | `apps/api/src/admin.controller.ts` | 55 | Admin routes | AdminService, audit, email | [x] FULL | checked, 1 confirmed (BUG-004) |
| 45 | `apps/api/src/admin.service.ts` | 91 | Admin listing DTOs/queue | Prisma, Auctions, contracts | [x] FULL | checked, 0 bugs found (perf note) |
| 46 | `apps/api/src/bids.controller.ts` | 53 | Bid/auto-bid/buy-now/my-bids routes | BidsService, http | [x] FULL | checked, 0 bugs found |
| 47 | `apps/api/src/bids.service.ts` | 656 | Bidding, auto-bid, buy-now, dashboard | Prisma, contracts, audit, email | [x] FULL | checked, 1 suspected (S-08) |
| 48 | `apps/api/src/payments.controller.ts` | 56 | Payment routes + webhook raw body | PaymentsService | [x] FULL | checked, 0 bugs found |
| 49 | `apps/api/src/payments.service.ts` | 278 | Checkout, webhook, mock-confirm, expiry | Stripe, Prisma, contracts, audit, email | [x] FULL | checked, 2 confirmed/suspected (BUG-003, S-05) |
| 50 | `apps/api/src/engagement.controller.ts` | 80 | Watch/registration/enquiry routes | EngagementService | [x] FULL | checked, 0 bugs found |
| 51 | `apps/api/src/engagement.service.ts` | 246 | Watchlist, bidder reg, enquiries | Prisma, Auctions, audit | [x] FULL | checked, 0 bugs found |
| 52 | `apps/api/src/uploads.controller.ts` | 111 | Sniffed upload + file serve | fs, crypto, contracts | [x] FULL | checked, 0 bugs found (sync write note) |
| 53 | `apps/api/src/email.service.ts` | 51 | Outbox + optional Resend | Prisma, fetch | [x] FULL | checked, 0 bugs found |
| 54 | `apps/api/src/audit.service.ts` | 58 | Audit write/list | Prisma | [x] FULL | checked, 0 bugs found |
| 55 | `apps/api/src/prisma.service.ts` | 12 | Prisma lifecycle | PrismaClient | [x] FULL | checked, 0 bugs found |
| 56 | `apps/api/test/rules.spec.ts` | 340 | 25 pure-rule unit tests | vitest, contracts, uploads sniff | [x] FULL | checked, 0 bugs (test gaps noted) |
| 57 | `apps/api/vitest.config.mts` | 9 | Test config | vitest | [x] FULL | checked, 0 bugs found |
| 58 | `apps/api/prisma/schema.prisma` | 359 | Data model, unique lot_number, unique payment.auctionId | Postgres | [x] FULL | checked, 0 bugs found |
| 59 | `apps/api/prisma/seed.ts` | 658 | Demo seed (26 lots, users, bids) | Prisma, bcryptjs, contracts | [x] SCAN | checked, 0 bugs found (guard present at :13-16) |
| 60 | `apps/api/prisma/migrations/0001_init/migration.sql` | 246 | Schema migration | — | [x] SCAN | checked, 0 bugs found |
| 61 | `apps/api/prisma/migrations/0002_engagement/migration.sql` | 125 | Engagement tables | — | [x] SCAN | checked, 0 bugs found |
| 62 | `apps/api/prisma/migrations/0003_agency/migration.sql` | 3 | Agency column | — | [x] SCAN | checked, 0 bugs found |
| 63 | `apps/api/prisma/migrations/0004_listing_rent/migration.sql` | 2 | Rent column | — | [x] SCAN | checked, 0 bugs found |
| 64 | `apps/api/prisma/migrations/0005_v2_launch/migration.sql` | 31 | V2 columns/tables | — | [x] SCAN | checked, 0 bugs found |
| 65 | `apps/api/prisma/migrations/migration_lock.toml` | 3 | Prisma lock | — | [x] SCAN | checked, 0 bugs found |
| 66 | `scripts/serve-site.mjs` | 123 | Static site + API proxy | http, https, fs, path | [x] FULL | checked, 1 confirmed (BUG-001) |
| 67 | `scripts/pg.mjs` | 49 | Embedded Postgres launcher | embedded-postgres, dotenv | [x] FULL | checked, 0 bugs found |
| 68 | `scripts/smoke.mjs` | 573 | 19-step HTTP journey script | fetch | [x] SCAN | checked, 0 bugs found (ran: PASS) |
| 69 | `eslint.config.mjs` | 39 | Lint config (ignores app.js/check.js) | eslint, ts-eslint | [x] FULL | checked, 0 bugs found |

### FEATURE LIST + TEST STATUS

| ID | Feature | Status | Evidence |
| --- | --- | --- | --- |
| F01 | Home: live cards, hero, stats, type tiles | PASS | Browser: 6 cards, 20 live, stats `20 / £13.6m / 3`, no overflow |
| F02 | Catalogue: search/filter/sort/URL sync | PASS | Browser 375px: `?type=FLAT&status=all` → 7 lots, filters pre-filled, no overflow |
| F03 | Lot page: facts, gallery, pack, SDLT preview, rent/mortgage, staff view | PASS (render) / gallery + staff UI not clicked | Browser guest + buyer: title, live status, SDLT rows=4, no reserve leak |
| F04 | Bidder registration (demo ID check) | PASS (API journey) | smoke step; lot page shows "Approved to bid" for buyer1 |
| F05 | Place bid: confirm dialog, validation, errors | PASS | Browser bad bid £700,000 → 400 → error message shown, dialog closed; smoke bid rules + parallel-bid race |
| F06 | Auto-bid (set/answer/cancel/private max) | PASS (API journey; UI not exercised) | smoke steps |
| F07 | Buy It Now (fixed price + race) | PASS (API journey; UI not exercised) | smoke steps |
| F08 | Watchlist save/list/remove | PASS | smoke + browser shows saved lot |
| F09 | Login/logout/register/forgot/reset | PASS (login + reset) / register UI + logout not clicked | Browser login works; curl reset flow 200 → old pw 401 → new pw 200; smoke |
| F10 | Seller listing create/edit/upload/submit | PASS (API journey; sell UI not exercised) | smoke; upload curl tests (fake PNG 415, 6MB 413, PDF 201, buyer 403) |
| F11 | Staff panel: tabs, approve/reject, enquiries, emails, audit | PASS (API journey; admin UI not exercised) | smoke approve/reject/double decide; audit 500 on `page=Infinity` = BUG-004 |
| F12 | Payments: checkout, decline, success, expiry | PASS (demo checkout) / Stripe flow NOT TESTED | smoke winner-only checkout decline→PENDING→success→PAID; Stripe URLs = BUG-003 |
| F13 | Enquiries: viewing/valuation/contact | PASS (API journey; UI forms not submitted) | smoke |
| F14 | Results, calendar, fees, market calculators | PARTIAL: pages 200; filters/ICS/calculators not clicked | smoke page 200; HTML full read; `check.js` maths pass |
| F15 | Agency portal register/login/dashboard | NOT TESTED in browser; API role checks read in code | — |

---

## PHASE 1 — AUTOMATED TOOL PASS (real output)

- **Dependencies:** `node_modules` present; `npm ls --depth=0` clean (Nest 11.2.15, Prisma 6.19.3, Stripe 23.4.0, Zod 4.6.7, Vitest 5.1.2, TypeScript 5.9.3). No fresh `npm install` run (would touch lockfile/node_modules).
- **Lint:** `npm run lint` → exit 0, no output. Note: `app.js` and `check.js` are in the ESLint ignore list, so the site script is NOT linted.
- **Typecheck:** `npm run typecheck` (contracts + api) → exit 0.
- **Tests:** `npm test` → exit 0; Vitest `1 passed (1)`, `25 passed (25)`, `673ms`; `node check.js` → "All site checks passed." Re-ran twice more: exit 0 both (no flakiness seen; suite duration ~0.7 s).
- **Build:** `npm run build` → exit 0 (contracts + api `tsc`).
- **Smoke:** `npm run smoke` → exit 0, 19 steps listed, `SMOKE PASSED`.
- **Audit:** `npm audit` → **4 high severity vulnerabilities**, all from the Prisma CLI tooling chain: `deepmerge-ts <8.0.0` (stack exhaustion, GHSA-ggr8-5vv4-36mx), `effect <=3.22.0` (ReDoS, GHSA-7589-6fvf-x4pw), via `@prisma/config` / `prisma`. Same 4 appear with `--omit=dev` because `prisma` is a devDependency hoisted at root. Fix requires `prisma@8` (breaking). Not reachable from the running API code (CLI tooling only).
- **HTML/static scan:** all 29 pages have `<main id="main">`; no `target="_blank"` without `rel=noopener`; no `<img>` without `alt`; no inline script or inline event handlers (CSP `script-src 'self'` is safe); no dead internal `.html` links; every `id` read by `app.js` exists in the matching page. No HTML/CSS validator tool installed; not run.
- **Node/npm:** Node v26.13.0, npm 11.20.0.

---

## PHASE 2 / 3 — CONFIRMED BUGS

Format: ID | Status | Severity | Category | Location | What is wrong | Evidence | Steps | Expected vs actual.

### BUG-001 | CONFIRMED | CRITICAL | B (runtime) | `scripts/serve-site.mjs:91`

- **What:** `decodeURIComponent(url.pathname)` is not wrapped in try/catch. One request with a malformed `%` sequence throws `URIError` in the http request listener and kills the whole site server process. No login is needed.
- **Evidence:** `curl 'http://127.0.0.1:3000/%E0%A4%A'` → `000`; next request to `/` → `000`. Server log:
  `[site] file:///.../scripts/serve-site.mjs:91  const pathname = decodeURIComponent(url.pathname); URIError: URI malformed ... node scripts/serve-site.mjs exited with code 1`.
- **Steps to reproduce:** start `npm run dev`; run `curl 'http://127.0.0.1:3000/%E0%A4%A'`; open `http://127.0.0.1:3000/`.
- **Expected:** 400 response, server keeps running. **Actual:** server crashes, site is down until restarted (the API stays up).

### BUG-002 | CONFIRMED | CRITICAL | F (security) | `apps/api/src/auth.service.ts:107-120`, `auth.controller.ts:52-56`

- **What:** When `RESEND_API_KEY` is empty (the default and the running demo config), `POST /auth/forgot-password` returns `demoResetUrl` with the live reset token in the HTTP response to an anonymous caller, for any email — including `admin@example.com`. Anyone can reset any account's password and log in.
- **Evidence:** `POST /auth/forgot-password {"email":"<throwaway>"}` → `{"ok":true,"demoResetUrl":"http://127.0.0.1:3000/account.html?reset=...","...}`. Then `POST /auth/reset-password` with that token → 200. Old password login → 401; new password login → 200.
- **Steps:** request a reset for a known email with no session/cookie; open the returned link; set a new password; log in.
- **Expected:** reset link goes only by email; API reply must not contain the token. **Actual:** token is in the reply body.
- **Note:** this is documented demo behaviour (LAUNCH_REPORT "shown reset link" launch task). It is still a live account-takeover hole in the shipped configuration. If deployed as-is, it must be treated as CRITICAL.

### BUG-003 | CONFIRMED | HIGH | E (data/API) | `apps/api/src/payments.service.ts:106-107`, `:118`; `scripts/serve-site.mjs` (no matching route)

- **What:** Stripe Checkout returns to `${WEB_URL}/payments/return?paymentId=...` (success) and `${WEB_URL}/payments/<auctionId>?status=cancelled` (cancel). The site server has no such pages or routes, so a paying Stripe user lands on the site's plain `404 Not found`. Also `checkoutUrl` for demo mode is `.../checkout/mock/<id>`, which is also a 404 (`app.js` ignores it in demo mode, so harmless today).
- **Evidence:** `curl /payments/return?paymentId=x` → 404; `curl /payments/x?status=cancelled` → 404; `curl /checkout/mock/x` → 404. Route list from `serve-site.mjs:92-118` has only static files and `/img/`.
- **Steps:** configure a Stripe test key, win a lot, pay in Stripe Checkout; or simply request those URLs.
- **Expected:** success/cancel page shows payment status. **Actual:** 404. (Stripe side itself not tested: no test keys.)

### BUG-004 | CONFIRMED | MEDIUM | B (runtime) | `apps/api/src/admin.controller.ts:42-44`, `audit.service.ts:33`

- **What:** `page` query is parsed with `Math.max(1, Number(page) || 1)` with no finite/integer check. `?page=Infinity` yields `skip = (Infinity-1)*200 = Infinity`, Prisma throws, and the API returns 500 `INTERNAL_ERROR` and logs an internal Prisma error.
- **Evidence:** admin session + `GET /api/v1/admin/audit?page=Infinity` → `500 {"error":{"code":"INTERNAL_ERROR",...}}`; log: `Invalid this.prisma.auditLog.findMany() invocation ... Argument 'skip' is missing.` `?page=-5` → 200.
- **Steps:** log in as admin, call `/api/v1/admin/audit?page=Infinity`.
- **Expected:** 200 with page clamped, or 400. **Actual:** 500.

### BUG-005 | CONFIRMED | MEDIUM | F (security) | `apps/api/src/auth.service.ts:76-80`, `apps/api/src/common/http.ts:141-142`

- **What:** Login timing reveals whether an email exists. Unknown email: only the fixed 250 ms wait. Known email with wrong password: bcrypt compare (cost 12) plus the 250 ms wait. The file defines `DUMMY_PASSWORD_HASH` with the comment "Constant-time-ish dummy hash compare so login timing does not reveal emails", but nothing uses it (dead code; `grep` finds the symbol only at its definition).
- **Evidence (3 runs each):** unknown email `0.255 s / 0.258 s / 0.258 s`; known email wrong password `0.524 s / 0.525 s / 0.523 s` (consistent ~2× difference).
- **Steps:** `POST /auth/login` with a random email vs `admin@example.com` and a wrong password; compare response time.
- **Expected:** comparable time for both. **Actual:** ~265 ms difference; email enumeration is possible.

### BUG-006 | CONFIRMED | LOW | Browser (console) | `app.js:212-219` (`currentUser`) used by `init()` on every page

- **What:** Every page load for a guest calls `GET /api/v1/auth/me`, which returns 401 by design. The catch in `currentUser` swallows it for the app, but the browser still logs a red console error on every guest page (5 such errors accumulated in the test session across pages).
- **Evidence:** console logs: `[error] Failed to load resource: the server responded with a status of 401 (Unauthorized)`; network: `GET /api/v1/auth/me → 401`.
- **Steps:** open `http://127.0.0.1:3000/` with no session, open DevTools console.
- **Expected:** no console errors for a normal guest visit (e.g. use a "who am I" endpoint that returns 200 `{user:null}`, or do not fetch when there is no session cookie hint). **Actual:** 1 red console error per page load.

---

## SUSPECTED BUGS (not reproduced; exact trace given)

### S-01 | SUSPECTED | MEDIUM | D (double submit) | `app.js:2103-2160` (sell form submit handler)

- **What:** The `#sell-form` submit handler has no in-flight guard and does not disable the submit button. Two quick clicks on "Submit for review" run two `POST /seller/listings` calls; two drafts are created, and both can be submitted, producing duplicate lots.
- **Trace:** click → `form.addEventListener('submit', async e => { e.preventDefault(); ... await api('/seller/listings', { method: 'POST', body: payload }) ... })`; no `disabled` set before the await. `api()` is plain fetch.
- **Expected:** one listing; button disabled until the reply. **Actual (by trace):** two listings. Not double-clicked in the browser during this audit.

### S-02 | SUSPECTED | LOW | D (double submit) | `app.js:1873-1904` (register form)

- **What:** Same missing guard on `#register-form` (and `#agency-register-form`). A double submit sends two register calls: the first creates the account and session, the second returns 409 `EMAIL_TAKEN`, so the user sees "An account with this email already exists" even though registration worked and they are logged in.
- **Trace:** `register.addEventListener('submit', async e => { ... const res = await api('/auth/register', ...); ... })`; button not disabled; server `register` returns 409 for the duplicate.

### S-03 | SUSPECTED | MEDIUM | E (integration) | `apps/api/src/main.ts:36-40`, `payments.controller.ts:17-26`, `payments.service.ts:188-208`

- **What:** `NestFactory.create(AppModule, { rawBody: true })` is used, and `main.ts` also adds its own `app.use(json({ limit: '200kb' }))` before `listen()`. Nest's body parser (which fills `req.rawBody` for Stripe signature checks) runs during `init()` after this custom json middleware. If the custom parser consumes the body first, `req.rawBody` stays undefined, `handleWebhook` falls back to `Buffer.from('')`, and every Stripe webhook fails signature verification (400 `INVALID_SIGNATURE`), so payments stay PENDING.
- **Why suspected:** needs Stripe keys + signed webhook to prove; not testable here. The 200 kb limit itself was verified working (150 KB JSON body reached validation, returned 400 not 413), so the custom parser does run first.
- **Expected:** signed Stripe webhooks accepted. **Actual (by trace):** possible `INVALID_SIGNATURE` on every webhook when Stripe is configured.

### S-04 | SUSPECTED | LOW | D (race) | `apps/api/src/auctions.service.ts:174-178`, `schema.prisma` (`lotNumber @unique`)

- **What:** Next lot number is `MAX(lot_number)+1` read inside the transaction, but the only row lock is `FOR UPDATE` on the one listing being approved. Two admins approving two different listings at the same moment can read the same MAX; the second `listing.update` then hits the unique `lot_number` constraint and returns an unmapped 500 (Prisma P2002).
- **Tested:** one 2-way parallel approval of two fresh listings (lot numbers 26 and 27, both 201) — NOT reproduced. Kept as suspected because the lock does not cover the MAX read.

### S-05 | SUSPECTED | LOW | D (race) | `apps/api/src/payments.service.ts:75-97`, `schema.prisma` (`Payment.auctionId @unique`)

- **What:** `ensureCheckout` checks then creates a payment with no lock/upsert. Two simultaneous `POST /payments/checkout/:auctionId` calls for a freshly won lot can both see no payment and both `payment.create`; the second fails the unique `auction_id` constraint → 500. Combined with BUG-003, a Stripe retry path is affected.
- **Tested:** not run (needs a freshly ended sold lot without a payment row).

### S-06 | SUSPECTED | LOW | F (security/DoS) | `apps/api/src/auth.controller.ts:41`

- **What:** Rate limit key `login-email:${email}` is global across IPs (20 tries / 15 min). An attacker can send 20 wrong logins for a known email from one IP and lock that account's logins for everyone for 15 minutes (account lockout DoS). The same bucket also makes IP-independent enumeration attempts possible. "Unknown email" logins also consume the bucket for that email.
- **Trace:** `rateLimit('login-ip:...', 10, 15m)` + `rateLimit('login-email:${email}', 20, 15m)`; bucket key has no IP.

### S-07 | SUSPECTED | LOW | C (logic) | `app.js:465` (`renderHome`)

- **What:** Home calls `/listings?status=live&pageSize=24` and uses `items.length` for the "N lots are live now" text and the hero statistics. With more than 24 live lots the count and combined guide price are silently capped at 24, while the API's `total` field has the real number.
- **Tested:** seed has 20 live, so the output is correct today (browser: "20 lots are live now").

### S-08 | SUSPECTED | LOW | C (logic) | `apps/api/src/bids.service.ts:564-581` (`cancelAutoBid`)

- **What:** Cancelling an auto-bid is allowed after the auction has ended and is not done inside the auction row lock/transaction used by bidding, so it can interleave with a bid or an ending and produce an audit entry for a closed auction. Cosmetic/consistency only.
- **Trace:** `cancelAutoBid` does `findUnique` then `update` then `audit.write` with no status or end-time check.

### S-09 | SUSPECTED | LOW | G (UI/UX) | `index.html:49-51`

- **What:** Hero statistics are hard-coded ("20" live lots, "£0m", "3" types) until `renderHome()` replaces them. If the data changes, users see wrong numbers on slow loads or if the API fails; this also creates a small layout shift. Currently matches seed data (20/£13.6m/3).

---

## PHASE 4 — LIVE BROWSER RESULTS

Browser: packaged Chromium (preview tool), viewport 375×812 and 1280×900, tab closed after tests. No screenshots taken (not requested).

- **Home (`/`)** — rendered after JS: 6 cards, count "20 lots are live now…", stats `20 / £13.6m / 3`, header CTA "Log in / Register to bid", horizontal overflow `-16 px` (none). Console: only the guest `/auth/me` 401 (BUG-006). Images and fonts loaded 200.
- **Catalogue (`/auctions.html?type=FLAT&status=all`)** — 7 cards, "7 lots (7 live, 0 coming soon)", filters pre-filled from URL, URL kept in sync; at 375 px overflow `-15 px` (none). PASS.
- **Lot page (`/property.html?lot=…0102`)** — guest: title "Orchard Cottage · Gavel & Key", "Live auction", "No bids yet", SDLT block has 4 rows, no reserve price anywhere in page text, verify note shown. Logged-in buyer1: "Approved to bid · demo ID check", next-bid note "£750,000 / step £10,000", watchlist button "Saved — remove from watchlist", bid controls visible. PASS.
- **Bid error path** — typed `700000`, clicked "Place bid": confirm dialog opened with correct fee £33,600, total £733,600, SDLT £25,000 (matches contracts). Clicked "Confirm bid": API 400, dialog closed, message "Your bid is below the minimum. The minimum acceptable bid is £750,000.", confirm button re-enabled. PASS.
- **Account page (`/account.html`)** — typed buyer1 credentials, clicked Log in: dashboard revealed, "Welcome back, Samantha Reeve", My bids table with seeded bids, watchlist shows Orchard Cottage, header shows "Samantha Reeve / My account / Log out". PASS.
- **Not exercised in the browser:** admin panel UI, sell form + uploads UI, results toggles, calendar ICS download, agency portal, checkout UI, register/reset UI, double-click cases, multi-tab concurrency, 768 px tablet view, visual/a11y (keyboard, focus, contrast), screenshots.

---

## TEST-QUALITY REVIEW (`ai-qa-review` lens — not counted as product bugs)

- 25 Vitest tests cover pure rules only (money, SDLT, auto-bid maths, bid rules/schemas, sniffing). No tests for controllers, auth, rate limits, session, serve-site, or the error filter.
- Suite re-run 3× today: 3/3 green, ~0.7 s, no flakiness observed.
- Smoke script (`scripts/smoke.mjs`) is a strong 19-step HTTP journey, but it is not part of `npm test`/CI and is not a pass/fail gate in any script other than `npm run smoke`.
- Test-data style: uses seed accounts (`admin@example.com`, `buyer1@example.com`, `DemoPass123!`) — project's own fixtures, acceptable for a demo; no fabricated locators.
- Closed AI loop: tests were authored together with the code by the same agent; they check the code as written (e.g. the SDLT/additional-home expected values in tests and code share one interpretation).
- Mutation testing NOT run: the audit is read-only and a mutation runner needs source edits. Stryker/mutmut are not installed.
- Missing test cases found by this audit: malformed URL on the site server, `page=Infinity`/NaN on paginated endpoints, forgot-password response shape, login timing, Stripe return URLs, concurrent approve/checkout races, double-submit guards.

---

## CROSS-FILE / INTEGRATION NOTES

- Every `api('/…')` call in `app.js` maps to an existing route and HTTP method in the controllers (checked against the route list above).
- Response field names used by `app.js` match the DTOs in `contracts` and `common/dto.ts` (public lot hides reserve and seller email — verified by curl `grep` = 0 and browser page text).
- Header/footer links: all internal `*.html` targets exist; all referenced element IDs exist in the matching page; no inline scripts/handlers conflict with the site CSP.
- Env vars: every `process.env.*` read in code exists in `.env.example` except `DISABLE_SCHEDULER` (documented in ARCHITECTURE only). `TEST_DATABASE_URL` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` are listed but unused.
- Rate limits, origin check (403 for foreign Origin, verified by curl), cookie flags (`HttpOnly; SameSite=Lax` on http, no `Secure` locally — correct), HSTS only behind https (by design).
- Prisma schema matches queries; `lotNumber`, `Payment.auctionId`, `Auction.listingId` uniques as described.

---

## NOT TESTED / NOT FULLY REVIEWED (reasons)

1. **Stripe test redirect + signed webhook** — no `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET` set; blocked by rule 5 (external service). BUG-003 and S-03 come from route/code traces only.
2. **Resend email delivery** — no `RESEND_API_KEY`; demo outbox path was tested (smoke).
3. **Auction-end scheduler and 24-hour payment expiry on a real clock** — requires changing server clock or waiting 24 h; not run. `finalise`/`expirePayments` were read and are covered only indirectly (smoke creates endings via seeded/clock data).
4. **Browser UI flows not exercised:** staff panel tabs/actions, sell form + file uploads UI, results filter/table toggle, calendar `.ics` download, agency portal, checkout demo confirm, register/forgot/reset UI, double-click guards, two-window concurrent bidding, 768 px tablet view, visual screenshots, keyboard/a11y audit.
5. **Fresh install** (`npm ci` / clean install) — skipped to avoid changing lockfile/node_modules under read-only rule; existing install verified with `npm ls`.
6. **Files scanned only (not line-by-line):** `site.css`, `scripts/smoke.mjs`, `scripts/pack.py`, `apps/api/prisma/seed.ts`, the 5 migration `.sql` files + `migration_lock.toml`, and 17 content HTML pages (about, acceptable-use, bidder-code, buying, client-money, complaints, cookies, disclosures, faq, glossary, how-it-works, insights, partners, privacy, selling, terms, valuation). `valuation.html` was partly read.
7. **HTML/CSS validator** — no validator installed; only a static grep scan was run.
8. **Mutation testing** — not run (read-only rule; no tool installed).

---

## TOP 10 MOST DANGEROUS

1. BUG-001 — one unauthenticated malformed URL kills the site server (site down).
2. BUG-002 — forgot-password returns the reset link to anyone; full account takeover including admin in demo mode.
3. BUG-003 — Stripe success/cancel URLs 404, so paid users land on an error page when Stripe is enabled.
4. BUG-004 — admin audit `?page=Infinity` returns 500 and logs an internal Prisma error.
5. BUG-005 — login timing shows whether an email has an account (unused dummy hash).
6. S-01 — sell form can create duplicate listings on double-click.
7. S-03 — Stripe webhooks may fail signature checks because the custom JSON parser can eat the raw body.
8. S-06 — per-email login rate limit is global; one attacker can lock a user out for 15 minutes.
9. S-04 — two simultaneous approvals can collide on lot number and return 500.
10. S-05 — two simultaneous checkout calls can collide on the unique payment row and return 500.

---

## HOW THE REQUESTED SKILLS WERE APPLIED

- **ponytail:** no source change was the smallest complete action; findings are evidence-only, no code edits; the fix suggestions in this report are minimal (one guard per gap).
- **brainstorming:** not needed to change anything; the request is a read-only audit with a fixed scope. No feature decisions were open.
- **receiving-code-review / requesting-code-review:** this report is the reviewer output; nothing was "fixed" or agreed with unverifiably.
- **verification-before-completion:** every claim above has a command output or an exact code trace; nothing is reported as passed unless it was run.
- **test-driven-development:** not applicable to a read-only audit (no production code written, no tests added).
- **systematic-debugging:** each confirmed bug was traced to its root cause (e.g. BUG-001 to the unguarded `decodeURIComponent`, BUG-004 to `Number('Infinity')`, BUG-005 to the unused dummy hash and the 250 ms-only path).
- **api-testing:** tested real endpoints with curl/Node fetch — auth boundaries, origin check, reset flow, pagination edge, big body, upload limits, session cookie flags, error shapes and status codes.
- **audit-context-building:** Phase 0 map (files, routes, trust boundaries, assumptions) was built before hunting; unenforced assumptions recorded (e.g. no lock around `MAX(lot_number)`, raw-body ordering, demo reset URL).
- **code-review-and-quality:** five-axis pass (correctness, readability, architecture, security, performance) over the changed files; performance notes: `admin.queue` N+1 mapping, unbounded bids include in admin listing, sync file write in upload handler.
- **ai-qa-review:** suite run 3× green, test smells and missing cases listed above; mutation testing skipped because source is read-only.

*End of report. No source files were modified. Waiting for your instruction.*
