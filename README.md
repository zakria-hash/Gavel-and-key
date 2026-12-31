# Gavel & Key — UK Property Auction Website

Gavel & Key is an online property auction website for England. Sellers list a property,
staff check it and publish it as a numbered lot, buyers bid online, and the winner pays a
reservation fee.

This repository holds the whole product: the public website, the server and database,
the tests, and the notes on what is still needed before the site can trade as a real
business.

**Status: Version 2 ("Launch Edition"), 31 December 2026.**
The site runs and the full journey works. It is not live yet. There are no real sales
and no real money. The lots are test data, the fee is an example, and the legal pages
are drafts. Read [Before launch — what is missing](#before-launch--what-is-missing)
and [LAUNCH_REPORT.md](LAUNCH_REPORT.md) before showing it as a live business.

## Version history

The git history has one commit per version, plus a cleanup commit and an audit-fix commit.
The full detail of each version is in the commit message.

| Commit | Date | Version | What it added |
| --- | --- | --- | --- |
| `88dd088` | 21 Dec 2026 | **Version 0** | First static site: plain HTML/CSS/JS with Supabase for login and data. Kept in this commit only; the `legacy/` copy was removed from the tree on 31 Dec 2026. |
| `e3f0a4f` | 30 Dec 2026 | **Version 1** | Real API and database (NestJS + PostgreSQL), seller, staff and buyer journey, bidding engine (2-minute soft close), payments, agency role, guides, calendar, fees and stamp duty calculator, "Saleroom" design. 25 pages. |
| `aef987b` | 31 Dec 2026 | **Version 2** | Photo and PDF uploads, email outbox, password reset, Buy It Now, four trust pages, deploy guide, audit fixes. 29 pages. |
| `c8ecdab` | 31 Dec 2026 | **Cleanup** | Removed the old Next.js UI and the `legacy/` folder; docs aligned with the static site. |
| `05b43af` | 31 Dec 2026 | **QA audit fixes** | All 15 bugs from the independent QA audit fixed; 26 API tests, 19-step smoke test and browser checks pass. |

For working notes, checks run and design reasons see [PROGRESS.md](PROGRESS.md). For the
launch list see [LAUNCH_REPORT.md](LAUNCH_REPORT.md).

## How the website works

### Roles

| Role | What they can do |
| --- | --- |
| Visitor | Browse the catalogue, view lots, past results, guides, fees and calculators. |
| Buyer | Register, pass the bidder check for a lot, bid, set an auto-bid, save lots to a watchlist, pay the reservation fee after winning. |
| Seller | Register, create and edit a listing, upload photos and PDF documents, submit the listing for review, track status, private reserve and highest bid. |
| Agency | Same as a seller, for client properties. Registers and logs in on `agency.html`. |
| Staff (admin) | Review the queue, approve or reject listings with a reason, read enquiries, the email outbox and the audit log. Staff accounts are created by the seed only. |

### The journey in short

1. **Seller lists a property** on `sell.html`: address, type, tenure, EPC, council tax
   band, key features, guide price, starting bid, private reserve, bid step, auction
   window, description, optional Buy It Now price, photos (upload or links) and PDF
   legal pack documents.
2. **Staff review** in `admin.html`. Approve gives the lot a lot number and an auction
   window; reject sends a reason back to the seller, who can edit and resubmit.
3. **Auction runs.** The lot appears in the catalogue once live. Bids need a bidder
   check for that lot (in this build the check is instant and stores only the ID type
   and the last 4 characters). Bids are checked and locked on the server.
   - **Soft close:** a bid in the last 2 minutes moves the end to bid time + 2 minutes.
   - **Auto-bid:** the buyer sets a private maximum; the server answers a competing bid
     with one step on the bid grid, up to that maximum. Only the owner sees it.
   - **Buy It Now:** if the seller set a fixed price (at or above the reserve), a
     registered buyer can take a live lot before any bid. It closes at the first bid.
4. **Result.** The server ends every auction itself. If the reserve is met, the
   highest bidder wins and a payment is created. The winner has 24 hours to pay.
5. **Payment.** The winner clicks "Pay reservation fee" in `account.html`. The amount is
   computed on the server from the winning bid. See [Payments and email](#payments-and-email).

### Rules and numbers to know

- **Buyer reservation fee:** 4.8% of the winning bid including VAT, minimum £6,000.
  **This is an example fee**, not a confirmed business fee. Seller commission is shown
  as "agreed at instruction" (no seller fee in this build).
- **Reserve price:** private. Only the owning seller/agency and staff see it.
- **Bid step:** per lot, £100 to £10,000. Starting bid and reserve are set by the seller.
- **Auction window:** 1 to 30 days, starting in the future.
- **Payment window:** 24 hours after the auction ends.
- **Stamp duty (SDLT) estimate:** England and Northern Ireland rates from 1 April 2025;
  standard, first-time buyer and additional home (+5 points); excludes the 2% non-resident
  surcharge. Estimate only.
- **Market figures** (mortgage rates, rents, yields) are estimates, not live data.
- **Password rule:** 8+ characters with upper case, lower case, a number and a special
  character (server rule in `packages/contracts`).

## What is built (Version 2)

- **Website:** 29 plain HTML pages at the repo root — home, catalogue, lot page, results,
  calendar, fees with stamp duty and total-cost calculators, market, buying and selling
  guides, valuation and viewing request forms, FAQ, glossary, about, contact, partners,
  insights, agency, sell, account, staff panel, and legal/trust pages.
- **Uploads:** sellers and agencies upload photos (JPG, PNG, WebP, max 5 MB) and PDF
  legal pack documents (max 10 MB) on `sell.html`. The file type is read from the first
  bytes, not the name. Files are stored in the upload folder (`UPLOAD_DIR`) and served
  at `/api/v1/files/<name>`. Uploaded photos become the lot gallery; uploaded PDFs
  replace the sample pack list on the lot page.
- **Emails:** outbid alert, auction won, Buy It Now, payment receipt and password reset
  are saved to an email outbox shown in the staff panel ("Email outbox"). If
  `RESEND_API_KEY` is set, the same text is sent through Resend. No other email is sent.
- **Password reset:** "Forgot your password?" on `account.html` gives a one-use link that
  expires in 1 hour. A new link cancels older unused links. A reset signs out all old
  sessions. The link goes by email only and never appears in the API reply. With no email
  provider key, the link is in the staff email outbox. For a local demo, set
  `ALLOW_DEMO_RESET_LINK=1` to also show the link in the reply (never in production).
- **Buy It Now:** optional fixed price per listing. Ends the lot sold; the fee is then due.
- **Trust pages:** bidder code of conduct, required disclosures, acceptable use policy and
  client money protection page. They state clearly that no redress or client money scheme
  membership is held, and list what a live business needs.
- **Bidding extras:** per-lot bidder registration, auto-bid, server-side watchlist,
  viewing/valuation/contact enquiries, masked public bid history.
- **Security:** bcryptjs cost 12, hashed session tokens, HttpOnly/SameSite=Lax cookie,
  same-origin check on changes, rate limits (login, register, bids, checkout, uploads,
  password reset, enquiries), CSP and security headers, live payment keys refused.
- **Deploy support:** [DEPLOY.md](DEPLOY.md) lists the steps and environment variables for
  a public server. `API_URL`, `API_HOST`, `SITE_HOST`, `SITE_PORT`, `TRUST_PROXY`,
  `ALLOW_DEMO_SEED` and `ALLOW_DEMO_CHECKOUT` are ready.

## Repository structure

| Path | What it is |
| --- | --- |
| `*.html` (29 pages at root) | The main website. Plain HTML/CSS/JS, no build step. |
| `site.css`, `app.js`, `check.js` | Site styles, site script (API calls, fee/SDLT/rent maths, UI), and the maths check script. |
| `assets/img/`, `sample-property.svg` | Lot photos, served by the site server at `/img/`, and the fallback image. |
| `apps/api/` | NestJS 11 API with Prisma and PostgreSQL. Base path `/api/v1`. |
| `apps/api/src/` | `auth`, `listings`, `bids` (bidding + Buy It Now), `auctions`, `payments`, `uploads`, `email`, `admin`, `engagement`, `audit` — each a controller + service. `common/` holds errors, DTO helpers and rate limiting. |
| `apps/api/prisma/` | `schema.prisma`, `seed.ts`, migrations `0001_init` to `0005_v2_launch`. |
| `apps/api/test/rules.spec.ts` | API unit tests (fees, bid grid, soft close, masking, SDLT, upload sniffing, schemas). |
| `packages/contracts/` | Shared Zod schemas, DTO types and rules used by the site and the API. |
| `scripts/serve-site.mjs` | Serves the main site on port 3000 and proxies `/api/*` to the API on port 4000. |
| `scripts/pg.mjs` | Embedded Postgres 19 for local development on port 54329 (no Docker needed). |
| `scripts/smoke.mjs` | Full-journey HTTP test through `http://127.0.0.1:3000`. |
| `CODE_MAP.md` | Where to read the code for each feature: money rules, tricky bid/payment/security code, and what each test proves. |
| `LAUNCH_REPORT.md` | Launch report: what improved from Version 1 and the full list of what is needed to go live. |
| `DEPLOY.md` | Steps and environment variables to put the site on a public host. |
| `PROGRESS.md` | Work log: every pass, checks run, what was not verified, deviations from the docs. |
| `PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `SECURITY.md`, `DESIGN_SYSTEM.md`, `TESTING.md`, `CODE_STYLE.md`, `ROADMAP.md`, `SITE_IMPROVEMENTS.md`, `NAME_RESEARCH.md`, `AGENTS.md` | Planning docs the build follows, and notes for future work. |

### Where the data lives

PostgreSQL, accessed only through the API.

- `users` (roles BUYER, SELLER, AGENCY, ADMIN), `sessions`, `password_reset_tokens`
- `listings` (with `buy_now_pence`, `pack_documents`, reserve, facts, features, images),
  `auctions`, `bids`, `auto_bids`, `bidder_registrations`, `watchlist_items`
- `payments`, `enquiries`, `email_outbox`, `audit_log`

## Run locally

Needs Node 22+ and npm. No Docker is required (the project starts its own Postgres).

```bash
npm ci
cp .env.example .env            # if .env is missing; also copy to apps/api/.env if needed
npm run db:up                   # terminal 1: embedded Postgres on 127.0.0.1:54329 — keep it running
npm run dev                     # terminal 2: API on :4000 and the site on :3000
```

Open `http://127.0.0.1:3000`. The browser only talks to port 3000; the site server
proxies `/api/*` to the API on port 4000. API health check:
`http://127.0.0.1:4000/api/v1/health`.

- `npm run db:seed` loads the sample data (26 lots).
- `npm run db:reset` wipes and reseeds (use it after testing to get back to the clean state).

### Seed data and test accounts

The seed creates 26 listings: 20 live photo lots, 2 upcoming, 3 ended (2 sold, 1 unsold),
1 pending staff review. Buy It Now is set on lots 2, 4, 8, 11, 14, 19 and 24 (lot 4 already
has a bid, so its Buy It Now is closed). Three buyers are pre-approved to bid on all
published lots.

All passwords are `DemoPass123!` unless noted.

| Role | Email | Notes |
| --- | --- | --- |
| Staff (admin) | `admin@example.com` | Password `demo-admin-pass-2026` (from `ADMIN_PASSWORD`). Staff panel: `admin.html`. |
| Buyer | `buyer1@example.com` | Pre-approved bidder, several leading bids, one paid win. |
| Buyer | `buyer2@example.com` | Won The Willows, Guildford; example fee waiting to be paid. |
| Buyer | `buyer3@example.com` | Pre-approved demo buyer. |
| Seller | `seller1@example.com`, `seller2@example.com` | Submit listings on `sell.html`. |
| Agency | `agency1@example.com` | Agency role; registers and logs in on `agency.html`. |

New accounts choose "Bid on properties" or "Sell a property" on `account.html`.

## Payments and email

- **No Stripe key set (default):** "Pay reservation fee" opens a labelled local test
  checkout where you can accept or decline. This is not a real payment.
- **Stripe test keys set** (`STRIPE_SECRET_KEY=sk_test_…`, `STRIPE_WEBHOOK_SECRET`): the
  site redirects to Stripe Checkout in test mode and the webhook is verified on the raw
  request body.
- **Live Stripe keys are refused on purpose.** The API will not start with a live key.
  Switching to live payments is a launch task (see below).
- **Email:** with no `RESEND_API_KEY`, all messages go to the staff outbox only. Set
  `RESEND_API_KEY` (and `EMAIL_FROM`) to send the same messages by email.
- **Uploads:** stored on the API server disk in `UPLOAD_DIR` (default `apps/api/uploads`,
  git-ignored). A host with a short-lived disk loses them on redeploy.
- No card data is ever stored by the site.

See [SECURITY.md](SECURITY.md) for the full security baseline, rate limits, headers and
the rules on sessions, passwords, CSRF and Stripe.

## Checks

```bash
npm run lint        # ESLint, target 0 errors
npm run typecheck   # contracts, API
npm run test:api    # 26 API unit tests (no database needed)
npm test            # API tests + node check.js (site maths)
npm run smoke       # needs db:up and npm run dev running; resets the dev DB first
npm run build       # contracts, API
```

`node check.js` tests the site maths in `app.js`: fee (£350k → £16,800; £630k → £30,240;
£100k → £6,000 minimum), money format, pound parsing, email rule, password rule, SDLT,
mortgage and yield helpers.

`npm run smoke` covers the golden journey over HTTP: headers and CSP, cross-origin 403,
seller draft → submit → edit lock, admin approve + double-decision 409, lazy go-live, bid
rules and roles, parallel bid race, masked history, winner-only checkout, test checkout
decline then success, deposit paid, bidder-registration gate, auto-bid, watchlist,
enquiries, admin lists, public list contract shape, password reset link
from the staff outbox with cancellation, the Buy It Now race, audit entries, and all site
pages returning 200.

**Last full run: 31 December 2026.** Lint 0 errors; typecheck passed; 26 API tests passed;
`node check.js` passed; smoke passed (19 steps) on a freshly restarted API; browser checks
in Chromium covered home, catalogue, lot page, buyer login, results, calendar, fees,
payment return messages, staff panel and the reset form.

**QA audit (31 Dec 2026):** an independent read-only audit found 15 bugs (6 confirmed,
9 suspected). All 15 are fixed and re-checked with real HTTP calls and browser checks.
See [BUG_REPORT.md](BUG_REPORT.md) for the audit record and the fixes.

**Not verified:** real Stripe redirect with a real Stripe account (the webhook signature
check was tested with a fake test key); the 24-hour payment expiry and the scheduler's
auction end are not covered by automated integration tests; the parallel approval,
parallel checkout and cross-IP login lockout fixes were not re-run at runtime; choosing
files through the native file dialog (files were fed to the inputs by script); mobile
widths for the Version 2 screens; Playwright/axe suites do not exist.

## Before launch — what is missing

The build is ready to host and show. It cannot take real money or trade as a business
until the items below are done. The same list, with more detail, is in
[LAUNCH_REPORT.md](LAUNCH_REPORT.md).

### 1. Legal, company and compliance
- Register/confirm the company; publish company number, VAT number, registered office,
  phone and business address.
- Join an approved redress scheme (for example The Property Ombudsman) before trading;
  show the scheme name and membership number.
- Join a government-approved Client Money Protection scheme if the business holds client
  money; open a separate designated client bank account; publish the certificate and
  written procedure.
- Register with HMRC under the money-laundering rules for estate agency work.
- Register with the ICO and pay the data protection fee; write a retention policy.
- Have a solicitor write the real auction terms and conditions of sale, seller commission
  agreement, privacy notice, complaints procedure and cookies notice. The pages on the
  site are drafts marked sample.
- Confirm the real business fee (the site shows 4.8% including VAT, min £6,000 as an
  example) and set the seller commission.
- Professional indemnity and public liability insurance.
- State clearly that the auctioneer acts for the seller, not the buyer.
- No trade-body membership (TPO, Propertymark, RICS) is held or claimed. Do not add one
  until it is real.

### 2. Payments
- Open a Stripe account (or other provider), pass their checks, and switch to live keys
  (the code refuses live keys today on purpose).
- Set the live webhook secret and test a paid fee, a declined card, a refund and a partial
  refund.
- Decide where client money lands, who holds the deposit, and how fees are refunded if a
  lot is withdrawn or a sale falls through.
- Send VAT receipts to buyers with the VAT number on them.

### 3. Email
- Buy the domain and add SPF, DKIM and DMARC records; open a sending account and set
  `RESEND_API_KEY` and `EMAIL_FROM` with a real sender address.
- Add email verification at sign-up. Today any email address can register.

### 4. Hosting, data and operations
- Domain, public URL and HTTPS. Follow [DEPLOY.md](DEPLOY.md): managed PostgreSQL, the
  API service, the site service.
- Move uploads from server disk to cloud storage (for example S3 or Cloudflare R2) so files
  survive a redeploy; remove personal data from public PDFs.
- Backups: daily managed database backups, file backups, and one test restore.
- Monitoring: uptime checks, error tracking, log retention, alerts.
- Make sure auction end and the 24-hour payment deadline run on time after a restart; add
  integration tests for both.
- Rate limits are kept in memory. Run one API instance at launch, or move them to Redis
  before scaling out. Set `TRUST_PROXY=1` behind a host proxy so limits see the real visitor IP.
- Security review / penetration test before taking real money; dependency audit; change
  the admin password; keep secrets in the host's secret store.
- Staff tools: paging for long admin lists, staff user management, cancel a lot, move an
  auction date, issue a refund.

### 5. Product and content
- Real identity and AML checks for bidders. The current bidder check is instant and stores
  only the ID type and the last 4 characters. Connect a provider (for example Stripe
  Identity, Onfido or Sumsub) before bidding.
- Sellers must supply full legal pack documents for every lot; add a staff review checklist.
- Replace the test lots with real properties, real photos, real team names and photos.
  Re-check the market figures and rates with current data.
- Agree the seller fee and decide who handles contracts, deposit release and a fall-through.
- Update the trust pages with real memberships and numbers once they are held.

### 6. Checks before switch-on
- Full browser walkthrough on desktop and phone with real Stripe test payments and real
  emails.
- Accessibility check and automated browser tests (none exist today).
- Solicitor review of the terms and privacy notice; cookie banner if analytics are added.
- Soft launch: a few real lots and invited buyers, with close monitoring.

### Smaller known limits in the current build
- Without an email provider, the reset link is only in the staff outbox. Set
  `ALLOW_DEMO_RESET_LINK=1` to show the link in the API reply for a local demo (never in
  production). The reply looks the same for known and unknown emails.
- Rate limits reset when the API restarts.
- Admin lists are not paginated.
- Uploaded files are kept on local disk and are lost on a host with a short-lived disk.
- Stripe success and cancel URLs now return to `account.html?payment=success` and `account.html?payment=cancelled`. A full Stripe redirect was not tested (Stripe is off in this build).

## More docs

| File | Read it for |
| --- | --- |
| [CODE_MAP.md](CODE_MAP.md) | Which file to read for each feature, where the money rules live, and where the tricky bid, payment and security code is. |
| [LAUNCH_REPORT.md](LAUNCH_REPORT.md) | Version 1 → Version 2 changes and the full go-live list. |
| [DEPLOY.md](DEPLOY.md) | Hosting steps and environment variables for a public URL. |
| [PROGRESS.md](PROGRESS.md) | Full work log, checks run, what was not verified, doc deviations. |
| [SECURITY.md](SECURITY.md) | Security rules, roles table, sessions, rate limits, headers, Stripe rules. |
| [ARCHITECTURE.md](ARCHITECTURE.md), [DATABASE.md](DATABASE.md) | System design, roles, data model. |
| [PRD.md](PRD.md), [ROADMAP.md](ROADMAP.md), [SITE_IMPROVEMENTS.md](SITE_IMPROVEMENTS.md) | Product requirements and the gap study against UK auction houses. |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | Design tokens ("Saleroom": green, chalk, marigold; Source Serif 4 + Public Sans). |
| [TESTING.md](TESTING.md), [CODE_STYLE.md](CODE_STYLE.md), [AGENTS.md](AGENTS.md) | Test plan, code style, and rules for assistants working in this repo. |
