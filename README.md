# Gavel & Key — Property Auction House

A near-real UK property auction website. The original Gavel & Key site (plain HTML, CSS and JavaScript at the repo root) is the main site. Its old Supabase layer is replaced by a working Gavel & Key API (NestJS + PostgreSQL/Prisma) built on the project docs.

> Demo only. No real sales or payments. Properties, sellers and bids are sample data. Fees are examples, not final business fees.

## What is in this repo

| Path | What it is |
| --- | --- |
| `index.html`, `auctions.html`, `property.html`, `results.html`, `fees.html`, `sell.html`, `account.html`, `admin.html`, `how-it-works.html` | **Main site** core pages — plain HTML/CSS/JS, redesigned 29 Dec 2026 |
| `calendar.html`, `buying.html`, `selling.html`, `valuation.html`, `faq.html`, `glossary.html`, `about.html`, `contact.html`, `partners.html`, `insights.html`, `terms.html`, `privacy.html`, `complaints.html`, `cookies.html` | **Main site** gap-study pages (29 Dec 2026): auction diary, buyer and seller guides, valuation request, help and legal pages |
| `site.css`, `app.js`, `assets/img/`, `sample-property.svg` | Main site styles, script and photos. `app.js` talks to the API at `/api/v1` |
| `apps/api` | NestJS 11 API — auth, listings, auctions, bids, payments, admin, audit |
| `apps/web` | Earlier Next.js 15 front end (kept as an alternate UI; not the main site) |
| `packages/contracts` | Shared Zod schemas, DTO types and rules (money, fee, bid step, 2-minute extension) |
| `scripts/serve-site.mjs` | Serves the main site on port 3000 and proxies `/api/*` to the API on port 4000 |
| `scripts/pg.mjs` | Embedded Postgres for local dev (port 54329) |
| `scripts/smoke.mjs` | Golden-journey HTTP test against the running API + site |
| `legacy/` | Archived first-version extras: old Supabase SQL, old fallback data and old readme |
| `PRD.md`, `DESIGN_SYSTEM.md`, `ARCHITECTURE.md`, `DATABASE.md`, `SECURITY.md`, `CODE_STYLE.md`, `TESTING.md`, `AGENTS.md` | The project docs this build follows |
| `ROADMAP.md`, `PROGRESS.md` | Plan, status, checks and known gaps |

## Run locally

Needs Node 22+ (tested on Node 26) and npm. No Docker needed.

```bash
npm ci
npm run db:up      # terminal 1: embedded Postgres on 127.0.0.1:54329 (keep running)
npm run dev        # terminal 2: API on :4000 and the main site on :3000
```

Open http://127.0.0.1:3000. `npm run db:seed` loads the sample data; `npm run db:reset` wipes and reseeds.

Copy `.env.example` to `.env` and `apps/api/.env` if they are missing.

### Demo accounts

All demo passwords are `DemoPass123!` unless noted.

| Role | Email | Notes |
| --- | --- | --- |
| Admin | `admin@example.com` | password `demo-admin-pass-2026` (from `ADMIN_PASSWORD`); open `admin.html` |
| Buyer | `buyer1@example.com` | won and paid lot 6 |
| Buyer | `buyer2@example.com` | won lot 23 (The Willows, Guildford); example reservation fee waiting to be paid |
| Seller | `seller1@example.com`, `seller2@example.com` | submit listings at `sell.html` |

New accounts choose a buyer or seller role on `account.html`.

### Payments

With no Stripe key set, the "Pay reservation fee" button uses a clearly labelled local demo test checkout (success or decline test card). With Stripe test keys set (`sk_test_…`, `STRIPE_WEBHOOK_SECRET`), it redirects to Stripe Checkout in test mode. The API refuses to start with a live key.

## What the main site does now

- **Home** — photo-led hero with the featured live lot and countdown, search deck that opens the catalogue with your filters, property-type tiles and stats counted from live lots, six soonest lots, four-step guide, fee band and seller band.
- **Catalogue / results** — filter sidebar (search, type, bedrooms, max price, status live/upcoming/all), sort, count and URL-synced filters; past results with computed demo stats, outcome/type/year/sort filters and a cards/table toggle.
- **Lot page** — large photo, key features, property facts (council tax band, lease details), Buyer Information Pack with 5 previewable sample documents, dated addendum warning, auctioneer's note, named lot contact, masked bid history, viewing request form, "total cost if you win" stamp duty calculator, .ics download, sticky bid panel with countdown, register-to-bid box (sample ID check), auto-bid (private maximum) box, bid preview and confirm dialog, save-lot button (account watchlist). The page refreshes bids every 15 seconds.
- **Bidding** — needs an approved bidder registration per lot. Auto-bid places one server step to answer a competing bid up to the buyer's private maximum; the maximum is visible only to its owner.
- **Account** — register as buyer or seller, log in, log out. My bids with status (Leading, Outbid, Won, Lost, Deposit paid), won lots with the "Pay reservation fee" button, Bidder checks, Watchlist (stored on the server), and seller listings.
- **Sell** — seller submits a full listing (title, address, postcode, type, tenure, council tax band, key features, guide price, starting bid, private reserve, bid step, auction window, description, lease details for leasehold, optional https photo links or sample image). Listings can be edited, resubmitted and tracked. Photo file uploads and legal pack uploads are not enabled yet.
- **Staff panel** — pending review queue, approve (gives a lot number and scheduled auction) or reject with a reason, published/rejected/draft tabs, viewings/valuations/messages panel (mark handled or reopen), recent audit log.
- **Market data** — `market.html` shows sample UK mortgage rates, average rents, leasehold costs and a mortgage calculator; each lot page shows estimated rent, gross yield and an indicative repayment. Lot seed data uses market-level prices, realistic service charges, ground rent and lease terms.
- **Fees** — buyer reservation fee 4.8% including VAT, minimum £6,000 (example), a stamp duty (SDLT) calculator for England and Northern Ireland (standard, first-time buyer, additional home; rates from 1 April 2025; excludes the 2% non-resident surcharge) and the "total if you win" breakdown. Seller commission is shown as "agreed at instruction" (no seller fee in this demo).
- **Guides and legal pages** — how it works, buyer guide (6 stages), seller guide (7 stages), auction calendar, glossary, FAQ, insights, about, contact, for estate agents, and sample terms, privacy, complaints and cookie notices. Legal and trust pages are clearly labelled sample; no trade-body membership is claimed.
- **Safety** — sessions use an HttpOnly cookie, server-side role checks, same-origin check on changes, rate limits, CSP and security headers on both the site and the API.

## Checks

```bash
npm run typecheck   # contracts, API, Next UI
npm run lint        # ESLint, 0 errors
npm test            # Vitest API + Next UI tests, plus node check.js for the site fee maths
npm run build       # contracts, API, Next UI
npm run smoke       # golden journey through http://127.0.0.1:3000 (needs API + site running; resets dev DB)
```

## Known gaps

See `PROGRESS.md`. Main gaps: no photo or legal-pack file uploads, no real payments, no email alerts, no real AML/identity checks (the demo ID check is instant and stores only the ID type and last 4 characters), no Buy It Now format, no partner programme, no Playwright/axe suites.
