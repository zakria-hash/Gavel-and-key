# Architecture

> Stack chosen in the earlier stack brief (TypeScript end to end). This document describes how the demo is actually put together. If the repo diverges, update this file.

## Overview

- **Stack:**
  - **Website:** 29 plain HTML pages at the repo root with `app.js` and `site.css` (no build step). `scripts/serve-site.mjs` serves them on :3000 and proxies `/api/*` to the API.
  - **API:** NestJS (current stable), TypeScript, `class-validator` DTOs + Zod schemas from the shared package.
  - **Database:** PostgreSQL 16+ with Prisma ORM (migrations in `apps/api/prisma/migrations`).
  - **Cache / throttling (optional):** Redis 7 via `REDIS_URL`; if unset, rate limits use in-memory storage (single API instance only).
  - **Payments:** Stripe test mode (Checkout Session + webhook), Stripe SDK; local demo test checkout fallback when `STRIPE_SECRET_KEY` is empty.
  - **Monorepo:** npm workspaces: `apps/api`, `packages/contracts`.
  - **Hosting:** local dev first; preview later: site + API as Node services on one host, managed PostgreSQL, environment variables in the host's secret settings (see `SECURITY.md`).
- **Main flow:** Browser → site server (`scripts/serve-site.mjs`, same-origin `/api/*` proxy) → NestJS API (`/api/v1/*`) → Service → Prisma → PostgreSQL → typed response → `app.js`.
  - Stripe webhook flow: Stripe → `POST /api/v1/payments/stripe/webhook` on NestJS (raw body, signature verified) → PaymentService → PostgreSQL.
  - Sessions: browser sends an HttpOnly cookie to the site server; the site server proxies `/api/*` to NestJS so the cookie is first-party on one origin. NestJS reads and checks the cookie itself on every request.

## Responsibilities

- **Website (`*.html`, `app.js`):**
  - Plain pages and one script; calls the API only through the small `api()` wrapper in `app.js`.
  - Renders the header and footer (`layout`), cards, lot page, forms and countdowns.
  - Does not contain business rules. It repeats some maths (fee, SDLT) for display, but the server decides.
  - Never holds secrets, Stripe keys, or the database connection.
  - The site server (`scripts/serve-site.mjs`) proxies `/api/*` to NestJS; no direct browser-to-API cross-origin requests.
- **API (`apps/api`):**
  - Authentication (session cookie), authorization (role checks + record ownership checks), input validation, response mapping, rate limiting.
  - Controllers stay thin: parse/validate request, call one service method, map result to a response DTO.
  - Global exception filter maps domain errors to HTTP responses with stable codes; global validation pipe with whitelist (strip unknown fields).
- **Service (`apps/api/src/**/**.service.ts`):**
  - All business rules and transactions: listing workflow, auction state transitions, bid rules and extensions, payment lifecycle, audit logging.
  - One service per domain: AuthService, UsersService, ListingsService, AuctionsService, BidsService, PaymentsService, AdminService, AuditService.
  - Bidding and auction ending run inside a database transaction that locks the auction row.
- **Database:**
  - Persistence, constraints (unique emails case-insensitive, amount checks, foreign keys), indexes.
  - Prisma migrations are the only way schema changes happen.
  - Application-level authorization is the primary access control; the API uses one least-privilege database role (not a superuser) that owns the schema. Row-level security (RLS) is not enabled in the demo because the database is never exposed to clients and the single app role would bypass it; if the database is ever exposed directly (for example via a BaaS API), enable RLS with the policies described in `DATABASE.md` first.
- **External services:**
  - Stripe (test mode): Checkout Session for the reservation fee; webhook for confirmation. Integration code lives in `apps/api/src/payments/stripe/`. No other external services in the demo. Image URLs are rendered as remote images (validated https, no SVG); no file storage service.
  - Redis (optional): throttler storage; no business data.

## Boundaries

- The UI does not access the database directly in this architecture.
- Keep business rules in the API service layer (`apps/api/src/<domain>/*.service.ts`), not duplicated in UI or controllers. The UI may show the same rules as help text, but never as the only check.
- Return typed, deliberately selected response fields rather than raw database rows. Never return Prisma models directly. Buyer-facing responses must not contain `reserve_price_pence`, password hashes, session tokens, user emails of other users, or internal Stripe ids. Map every response through a response DTO in `packages/contracts` or the API `*.mapper.ts`.
- Money: store and compute as integer pence (`_pence` suffix). Convert to/from strings only in the UI. Never use floats.
- Time: store `timestamptz` in UTC. Compare times with the database/server clock. The browser clock is used only to render the countdown, corrected by a server-time offset.
- Server is the source of truth for auction state: `SCHEDULED`, `LIVE`, `ENDED_SOLD`, `ENDED_UNSOLD`. State changes happen only in `AuctionsService` and `BidsService` inside a transaction; clients cannot set state.
- API base path: `/api/v1` (except the Stripe webhook at `/api/v1/payments/stripe/webhook` which needs the raw body).
- Error shape (all errors): `{ "error": { "code": "BID_TOO_LOW", "message": "Human readable message", "fields": { "amount": "Message" }, "details": { "minimumBidPence": 15100000 } } }`. HTTP statuses: 400 validation, 401 not signed in/invalid session, 403 signed in but forbidden, 404 missing or hidden resource, 409 conflict (stale bid, already decided, duplicate), 410 expired payment window, 429 rate limited, 500 unexpected.

## Project structure

```
gavel-and-key/
  *.html                        # 29 public pages (home, auctions, lot, sell, account, admin, ...)
  app.js, site.css, check.js    # site script, styles, maths self-check
  assets/img/                   # lot photos
  apps/api/                     # NestJS API
    prisma/                     # schema.prisma, migrations, seed.ts
    src/                        # flat controllers + services, common/ helpers
    test/rules.spec.ts          # Vitest unit tests
  packages/contracts/           # shared Zod schemas, DTO types, money helpers
  scripts/                      # serve-site.mjs, pg.mjs, smoke.mjs
  docker-compose.yml
  .env.example                  # names only, no secrets
  docs: README.md, CODE_MAP.md, PRD.md, ARCHITECTURE.md, DATABASE.md,
  SECURITY.md, CODE_STYLE.md, TESTING.md, AGENTS.md
```

## Implementation layout (as built)

- The site is the 29 HTML pages at the root, `app.js` (layout, API calls, page scripts) and `site.css`. The sample image is `/sample-property.svg` at the root.
- API feature code is flat under `apps/api/src/` (controller + service pairs for auth, listings, auctions, bids, payments, uploads, email, admin, engagement, audit; `common/` helpers; `app.module.ts`). Schedulers run inside `AuctionsService`/`PaymentsService` every 30 s / 60 s (`DISABLE_SCHEDULER=1` turns them off).
- Local database: `scripts/pg.mjs` runs embedded Postgres on 127.0.0.1:54329 (data in `.pgdata`); `docker-compose.yml` is kept for machines that have Docker.
- When `STRIPE_SECRET_KEY` is empty, payment confirmation uses the labelled local demo test checkout (`POST /api/v1/payments/:id/mock-confirm`); when a Stripe test key is set, only Stripe Checkout and the signed webhook are used.
- Tests: Vitest units (`apps/api/test/rules.spec.ts`), `node check.js` for the site maths, and `scripts/smoke.mjs` HTTP smoke. Jest/Playwright in the plan below are not built.

## Key decisions and exceptions

| # | Decision | Reason | Exception / revisit trigger |
| --- | --- | --- | --- |
| 1 | Static HTML site + NestJS API in one repo | Matches the stack brief; clear separation between UI and business rules | — |
| 2 | npm workspaces | Built into Node; no extra tool install | Switch only by agreement |
| 3 | Prisma ORM | Typed access, versioned migrations, good NestJS support | — |
| 4 | Database-backed sessions in an HttpOnly cookie (not JWT) | Simple to revoke, no token refresh logic, safe with Stripe redirects; cookie stays first-party via the site server proxy | — |
| 5 | `scripts/serve-site.mjs` proxies `/api/*` to NestJS | One origin for cookies and CSRF origin checks; no CORS setup | — |
| 6 | Row lock (`SELECT ... FOR UPDATE` on the auction row) for bids and auction ending | Prevents two winners and late bids on Postgres without extra infrastructure | — |
| 7 | Polling every 5 s for live bid updates (no WebSocket in the demo) | Simple, reliable on free preview hosts; enough for a demo | Add Redis pub/sub + WebSocket/SSE only if live bidding needs sub-second updates |
| 8 | Redis optional (throttler only) | Keeps local setup simple; one less service to run | Set `REDIS_URL` when the API runs more than one instance or on preview |
| 9 | Stripe Checkout Session (hosted page), not embedded Elements | Lowest card-data scope; less UI to build and test | Embedded Elements if design later requires staying on-site |
| 10 | Image URLs + sample images (no upload service) | No storage service, no file validation risk in demo | Real upload needs object storage + scanning; out of scope |
| 11 | Payment status only via verified webhook (`checkout.session.completed`), or the local demo checkout's `mock-confirm` endpoint when no Stripe keys are set; return page only reads status | Webhooks are the reliable source of truth; demo checkout lets the full journey run without Stripe keys | When Stripe test keys are set, `mock-confirm` returns 404; never enabled in production |
| 12 | Scheduler inside the API process (NestJS interval, every 30 s) plus lazy finalisation on read | Single instance demo; no separate worker needed; idempotent, safe if delayed | Move to a separate worker or a queue if more than one instance or jobs get slow |
| 13 | Currency GBP only, integer pence | One market in scope; avoids rounding errors | — |
| 14 | No RLS in demo | DB not exposed; app-role authorization tested; RLS adds complexity for one app role | Enable RLS before any direct client database access |
| 15 | Placeholder admin created by seed script from env vars | No public admin signup path | — |

## Environments

| Environment | Where | Database | Stripe | Notes |
| --- | --- | --- | --- | --- |
| Development | Local machine | Docker Postgres (compose), DB `auction_demo_dev` | Test mode keys from `.env.local` (never committed) | Seed data; `npm run dev` starts web + API |
| Test | Local machine / CI | Docker Postgres, DB `auction_demo_test` (dedicated, reset per run) | Stripe test mode; webhook mocked in tests | Tests never touch dev or production data |
| Preview | One host, added after the core journey works | Managed Postgres, separate database `auction_demo_preview` | Stripe test mode only | Sample data only, no real customer data; hosting and costs checked at that time |

## Cost note

No exact hosting prices are recorded here. Check current prices before the preview step: managed Postgres has free or low-cost tiers, and web/API containers have low-cost or free tiers. Record the actual chosen services and monthly cost in the report when the preview is set up.
