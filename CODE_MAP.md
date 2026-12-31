# Code map

A short guide for the next person: where to read the code for each feature, where the
money rules live, and where the tricky bid, payment and security code is.

Line numbers were right on 31 December 2026. If a line has moved, search for the
function name.

## Read in this order

1. [README.md](README.md) — what the site is, how it works, how to run it.
2. `packages/contracts/src/index.ts` — the shared rules (fees, bid step, soft close,
   password rule, upload and listing rules). Start here for "what should happen".
3. `apps/api/src/` — the server. `*.controller.ts` gives the routes; `*.service.ts` holds
   the logic. Read the service next to the controller you care about.
4. `app.js` — the website script. Find your feature in the section headers, then read
   `init` at the bottom (around line 2694) to see which page calls which function.

## Feature → where to look

| Feature | Server | Website |
| --- | --- | --- |
| Routes and base path (`/api/v1`) | `apps/api/src/main.ts` (routes set up from line ~70), `apps/api/src/app.module.ts` | `api()` in `app.js` (~136), `scripts/serve-site.mjs` (proxy from line 52) |
| Register, log in, log out, me | `auth.controller.ts`, `auth.service.ts` (`register` 42, `login` 70, `logout` 159) | `account.html`, `initAccount` in `app.js` (~1792), `drawAuth` (~373) |
| Seller lists a property | `listings.controller.ts` (seller routes), `listings.service.ts` (`create` 63, `update` 78, `submit` 102) | `sell.html`, `initSell` (~1929) |
| Photo and PDF uploads | `uploads.controller.ts` (`POST /uploads` 54, `GET /files/:name` 96) | `uploadFile` and `uploadMime` in `app.js` (~172–205), upload inputs in `initSell` |
| Public catalogue, lot page, results | `listings.service.ts` (`publicList` 144, `publicGet` 217); DTO shaping in `common/dto.ts` (`toPublicListingDto` 130) | `initCatalogue` (~532), `renderLot` (~812), `initResults` (~616) |
| Staff review (approve / reject) | `admin.controller.ts`, `admin.service.ts` (lists and audit), `auctions.service.ts` (`approveListing` 162, `rejectListing` 213) | `admin.html`, `initAdmin` (~2154) |
| Enquiries (viewing, valuation, contact) | `engagement.controller.ts`, `engagement.service.ts` (`createEnquiry` 176) | `wireEnquiryForm` (~2455) |
| Bidder check | `engagement.service.ts` (`registerBidder` 109) | `registerBoxHTML` (~796), `loadRegistrations` (~1663) |
| Watchlist | `engagement.service.ts` (`watch` 62, `watchIds` 77, `watchlist` 86) | `loadWatchlist` (~1635) |
| Bidding | `bids.controller.ts`, `bids.service.ts` (`placeBid` 151) | `renderLot` (~812), `loadBids` (~1556) |
| Auto-bid (private maximum) | `bids.service.ts` (`setAutoBid` 295, `cancelAutoBid` 564, `getAutoBid` 585) | auto-bid box inside `renderLot` |
| Buy It Now | `bids.service.ts` (`buyNow` 467) | Buy It Now button in `renderLot` |
| Payment of the reservation fee | `payments.controller.ts`, `payments.service.ts` (`ensureCheckout` 60, `mockConfirm` 235) | `payFlow` (~1621), won-lot button in `loadAccount` (~1768) |
| Password reset | `auth.controller.ts` (`forgot-password`, `reset-password`), `auth.service.ts` (`forgotPassword` 89, `resetPassword` 114) | `account.html`, reset box in `initAccount` |
| Email outbox and sending | `email.service.ts` (`send` 16, `recent` 37); messages are triggered from `auth.service.ts`, `auctions.service.ts`, `payments.service.ts`, `bids.service.ts` | Staff panel tab in `initAdmin` (~2154) |
| Audit log | `audit.service.ts` | Last tab in `initAdmin` |
| Fees, stamp duty, "total if you win" | Rules in `packages/contracts/src/index.ts`; server computes the charge in `payments.service.ts` (`ensureCheckout`) | `initFees` (~1499), `sdltFormHTML` (~2408), `wireSdlt` (~2424), `stampDuty` (~2348) |
| Market page, mortgage calculator, yield | Seed data in `apps/api/prisma/seed.ts`; yield helper in contracts | `initMortgageCalc` (~2579), `grossYieldPct` (~57) |
| Calendar, `.ics` download | — | `initCalendar` (~2514), `icsFor` (~2372) |
| Agency page | Same routes as seller (`listings`) | `agency.html`, `initAgency` (~2621) |
| Database schema, migrations, seed | `apps/api/prisma/schema.prisma`, `prisma/migrations/0001`–`0005`, `prisma/seed.ts` | — |
| Shared types and validation | `packages/contracts/src/index.ts` | Password rule copy: `passwordProblems` (~105) and `isEmail` (~88) in `app.js` |

## Where the money rules live

All amounts are integer pence. "£" only appears on screen.

| Rule | One source of truth | Value |
| --- | --- | --- |
| Buyer reservation fee | `reservationFeePence` in `packages/contracts/src/index.ts` (~81) | `FEE_RATE = 0.048` (4.8% including VAT), `FEE_MIN_PENCE = 600_000` (£6,000). Example fee, not confirmed. |
| Bid step limits | `MIN_STEP_PENCE`, `MAX_STEP_PENCE` in contracts (~51) | £100 to £10,000 per bid step |
| Minimum next bid | `minimumAcceptableBid`, `isValidBidAmount` in contracts (~137, ~143) | one step over the leading bid, or the starting bid |
| Auto-bid step | `autoBidResponse` in contracts (~182) | one bid-grid step over the other bid |
| Stamp duty (SDLT) | `stampDutyPence` in contracts (~98) | England and NI, rates from 1 April 2025 |
| Money format and parsing | `formatMoneyPence`, `parsePoundsToPence` in contracts (~57, ~68) | — |
| Price cap | `MAX_PRICE_PENCE` in contracts (~41) | £100,000,000 |

**Careful:** the website has its own copies of a few calculations so pages work before
data loads: `reservationFee` (~41), `stampDuty` (~2348) and `toPence` (~63) in `app.js`.
If you change a rate, change the contract and `app.js` together, and run `node check.js`.
The server always charges the contract amount; the `app.js` copies are for display only.

## The tricky code

| What is tricky | Where | Why it matters |
| --- | --- | --- |
| Bid race (two bids at the same moment) | `placeBid` in `bids.service.ts` (151); row lock `FOR UPDATE OF a` (130) inside `$transaction` (156) | The auction row is locked, then rules are checked again inside the transaction. Do not move checks outside it. |
| Auto-bid answering | `setAutoBid` (295) and helper calls in `placeBid`; pure part in `autoBidResponse` (contracts 182). Comments at lines 210, 346, 371 | Auto-bids only step by the bid grid, never jump to the maximum. The maximum is never shown to anyone else. Check both the manual-bid and auto-bid paths. |
| Soft close | `extendedEndAt` in contracts (154); used in `placeBid` and `buyNow` | A bid in the last 2 minutes moves the end to bid time + 2 minutes. |
| Buy It Now | `buyNow` in `bids.service.ts` (467) | Fixed price must be at or above the reserve and not below the starting bid. Closes at the first bid. Uses the same lock as `placeBid`. |
| Auction ends and state changes | `auctions.service.ts`: `evaluateStates` (52), `syncAuction` (73), `finalise` (91) | A timer runs these; page reads also call `syncAuction`. `finalise` picks the winner, sets `ENDED_SOLD` or `ENDED_UNSOLD`, creates the payment and sends the email. Runs in a transaction. |
| Payment deadline | `expirePayments` in `payments.service.ts` (271), timer set in `onModuleInit` (41) | Marks unpaid payments `EXPIRED` after 24 hours (`PAYMENT_WINDOW_MS`). |
| Checkout and Stripe webhook | `ensureCheckout` (60), `handleWebhook` (211), `markPaidBySession` (197), `mockConfirm` (235) in `payments.service.ts`; raw body set in `payments.controller.ts` (21) | The webhook needs the raw request body for the signature check. `mockConfirm` only works when no Stripe key is set and `ALLOW_DEMO_CHECKOUT` is on. Amount is always the stored payment amount. |
| Live key refusal | `payments.service.ts` constructor (30–37) | The API refuses to start if `STRIPE_SECRET_KEY` is not `sk_test_…`. Change this only as a launch task. |
| Upload file-type check | `SIGNATURES` (19), `sniffUpload` (37), `POST /uploads` (54), `GET /files/:name` (96) in `uploads.controller.ts` | Type comes from the first bytes, not the file name. Short files are rejected. Served with `nosniff` and an exact content type. |
| Password reset tokens | `forgotPassword` (89), `resetPassword` (114) in `auth.service.ts` | One use, 1 hour life. A new link cancels older unused links. Reset deletes all sessions for that user. |
| Admin double decision | `approveListing` / `rejectListing` in `auctions.service.ts` (162, 213) | A lot can only be approved or rejected once; a second try returns 409. |
| Role gates | `requireUser`, `requireRole` in `common/http.ts` (18, 23) | Controllers call these at the top of each protected route. |
| Seed guard | Top of `apps/api/prisma/seed.ts` (~15) | `npm run db:seed` refuses to run when `NODE_ENV=production`, unless `ALLOW_DEMO_SEED=1` is set on purpose. Keeps test accounts and data off a real host. |

## Security code

| Concern | File and function |
| --- | --- |
| Sessions: random token, stored hashed | `newSessionToken` (`common/http.ts` 35), `hashToken` (31), `createSession` / `userForToken` / `logout` in `auth.service.ts` (137, 149, 159) |
| Session cookie (HttpOnly, SameSite=Lax, Secure on https) | `setSessionCookie` / `clearSessionCookie` (`common/http.ts` 59, 71), `SESSION_COOKIE` (39), `SESSION_TTL_MS` (40, 7 days) |
| Who is logged in on each request | Session middleware in `main.ts` (~60–70) |
| Same-origin check on changes | `originCheck` (`common/http.ts` 127), used in `main.ts` (44) |
| Rate limits (in memory) | `rateLimit` (`common/http.ts` 86), global limit in `main.ts` (48); route limits in `auth.controller.ts`, `bids.controller.ts`, `payments.controller.ts`, `uploads.controller.ts`, `engagement.controller.ts` |
| Security headers and CSP | `securityHeaders` (`common/http.ts` 114), set in `main.ts`; site CSP and headers in `scripts/serve-site.mjs` (33) |
| Password hashing | bcryptjs cost 12 in `auth.service.ts` (`register`, `login`); dummy hash to hide timing in `common/http.ts` (142) |
| Roles | `requireRole` (`common/http.ts` 23); roles list in contracts (5) |
| Validation of input | Zod schemas in `packages/contracts/src/index.ts`, applied with `parseWith` (`common/http.ts` 12) |
| Error replies (no stack traces to users) | `DomainError`, `AllExceptionsFilter` in `common/errors.ts` |
| Trust proxy (real visitor IP behind a host proxy) | `TRUST_PROXY=1` check in `main.ts` (38) |
| Upload safety | `uploads.controller.ts` (see tricky code above) |
| Live payment key refusal | `payments.service.ts` constructor (30–37) |
| Test checkout and seed blocked in production | `mockConfirm` in `payments.service.ts` (~244, `ALLOW_DEMO_CHECKOUT=1` to opt in); guard at the top of `apps/api/prisma/seed.ts` (~15, `ALLOW_DEMO_SEED=1` to opt in) |

The full rules and the reasons are in [SECURITY.md](SECURITY.md). Read it before you
change any of the code above.

## Tests: what each one proves

| File | Covers |
| --- | --- |
| `apps/api/test/rules.spec.ts` | Pure rules: fee (including the £6,000 minimum), bid grid, minimum bid, soft close, auto-bid step, name masking, SDLT, password rule, upload sniffing (including short files), schemas including listing and Buy It Now rules. No database needed. |
| `scripts/smoke.mjs` | The full journey over HTTP against `http://127.0.0.1:3000`: auth, seller → staff, lazy go-live, bid rules and race, auto-bid, Buy It Now race, checkout decline and success, password reset, watchlist, enquiries, uploads, headers, audit, and all 29 pages returning 200. Needs `npm run dev` running and resets the dev database. |
| `check.js` | The website maths in `app.js`: fee, money format and parsing, email and password rules, SDLT, mortgage, yield. |

Not covered by tests today: the auction end timer and the 24-hour payment expiry running
on a real clock, the Stripe test redirect and webhook, and the browser flows (done by hand
in Chromium on 31 December 2026). See `TESTING.md` and `PROGRESS.md`.

## Small traps for the next reader

- **Rules live in more than one place.** Contracts are the truth for the server; `app.js`
  copies some maths for display; `auth.controller.ts` and the services repeat a few route
  checks. Change both sides and run the tests.
- **The HTML header and footer are added by `app.js`** (`layout`, ~281), not written in
  each HTML page. Page HTML has a placeholder element.
- **The website has no build step.** Editing `app.js`, `site.css` or a page and
  refreshing the browser is enough. Hard refresh if the browser cached the file.
- **`apps/web/` is an older Next.js UI**, not the main site. You can ignore it for the
  main journey.
- **`legacy/` is archived Version 0.** Nothing in the main site imports it.
- **Demo-only helpers:** `mockConfirm` payment, shown reset link, and the instant bidder
  check. They are marked in code and listed as launch tasks in `LAUNCH_REPORT.md`.
