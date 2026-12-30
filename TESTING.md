# Testing

> Start with the PRD's "Done when" criteria. A passing test is useful only if it would catch the behaviour being wrong.

## Commands

- **Install:** `npm ci`
- **Local database:** `npm run db:up` starts embedded Postgres on 127.0.0.1:54329 (no Docker needed); keep it running.
- **Dev (API + web):** `npm run dev` (API compiles with `tsc` then runs `dist/main.js`; web is Next.js on :3000 with `/api/*` rewritten to :4000).
- **Tests (all):** `npm test` — Vitest unit tests for API/contracts rules and web helpers; no database needed.
- **API tests:** `npm run test:api` (Vitest: money, fee, bid grid, extension window, masking, schemas).
- **Web unit tests:** `npm run test:web` (Vitest, node environment: formatters and status labels).
- **Smoke (golden journey, real API + DB via the Next.js origin):** `npm run smoke` — needs API + web running; it resets and reseeds the dev DB, registers a seller, creates and approves a listing, waits for it to go live, places bids, races two parallel bids, pays the seeded won lot with the demo test checkout (decline then success), and checks reserve privacy, role blocks, origin check and the audit log.
- **Lint:** `npm run lint`
- **Type check:** `npm run typecheck`
- **Build:** `npm run build`

**V1 status:** unit tests and `npm run smoke` are implemented and passing. Not built yet: Playwright E2E + axe accessibility runs, React component tests, DB-backed API integration suites for the scheduler's auction end and the Stripe webhook signature path (those paths exist in the API but are only exercised by the smoke's seeded ended lot / mock checkout), and a test that forces a late bid to extend the clock in the running app (unit-tested only).

## Workflow

1. Turn the story's "Done when" criteria into tests before implementation where practical. Write the failing test first for bid rules, permissions and payment logic; see it fail for the right reason.
2. Cover the happy path, empty state, failures, and denied access for every story. Map PRD edge cases directly to tests (see the table below).
3. Implement the story and run the relevant tests; fix failures rather than weakening the assertions. Never change a test to expect wrong behaviour; if the rule changed, update PRD.md first and say so.
4. Run the agreed full checks before merging: `lint`, `typecheck`, `test`, `build`, and `test:e2e` for user-facing stories. Review any failures or skipped checks; a skipped test must have a reason and a linked follow-up.
5. For critical logic — bid validation, extension, auction end/reserve, fee calculation, payment winner check, authorization — use mutation testing or deliberately change behaviour in a safe local test to check that tests catch it. Example: change the extension window from 120 s to 0 or remove the seller-cannot-bid check and confirm a test fails. Investigate surviving mutations; some may be equivalent rather than evidence of a weak test. (Run mutation checks locally; record the date and what was mutated in the story notes.)

## Test boundaries

- Mock external providers or unreliable network calls when appropriate: Stripe API calls (Checkout Session creation) and the Stripe webhook signature path. For the payment flow, use Stripe test mode cards in Playwright (`4242 4242 4242 4242` success, `4000 0000 0000 0002` decline) and stub webhook delivery in integration tests by signing a test payload with the test webhook secret. Never call live Stripe.
- Exercise real application services and a dedicated test database in integration tests where practical: bid placement, auction ending, payment webhook handling and authorization run against real Postgres (`auction_demo_test`) with Prisma migrations applied, reset between test files/suites. Mock at the HTTP/external edge, not the service layer.
- Unit tests isolate dependencies when that makes sense: money parsing/formatting, bid minimum and step calculations, fee calculation (5% min £6,000, in pence), late-extension time maths, masked name formatting, state transition guards.
- Never use production data or real production credentials in tests. No real customer data anywhere. Tests use seeded fixtures with fixed UUIDs or create their own rows.
- **Test data:** each API suite creates its own users/listings/auctions via factories (`apps/api/test/factories/`); never depend on seed data. Clean tables between suites or wrap each test in a transaction rollback where the code allows. Playwright uses a fresh seeded database per run.
- **Time:** services accept an injectable clock (`now(): Date`) so late-bid boundary tests are deterministic (bid at end − 120 s extends; at end → rejected; at end + 1 ms → rejected). The database row lock still uses real DB time for production; clock injection is for unit/service tests and verified by at least one real-clock integration test.
- **Concurrency test:** fire two `placeBid` requests in parallel (`Promise.all`) with the same minimum amount on a live auction; assert exactly one 200/201 and one 409, and that the database has one LEADING bid and consistent `current_bid_pence`. Repeat for a bid racing auction ending.

## What to test (mapped to PRD)

### Unit tests
- `parsePoundsToPence` / `formatMoneyPence`: `"150,000"` → `15000000`; `"150000.50"` → `15000050`; rejects `"12.345"`, `"-5"`, `"abc"`, empty.
- Minimum acceptable bid: no bids → `starting_bid_pence`; with bids → `current_bid_pence + bid_step_pence`.
- Bid validation: below minimum, off step grid (`(bid − starting) % step != 0`), non-whole pounds, zero/negative, above a sane maximum (e.g. £100,000,000) → invalid.
- Extension: bid at `end_at − 120s` → new end = `bidTime + 120s`; at `end_at − 1ms` → extends; at `end_at` → rejected; extension resets on later late bid.
- Fee: 4.8% of winning bid including VAT rounded half up to the penny, minimum 600000 pence (£6,000); example £200,000 → £9,600; £20,000 → £6,000 minimum; £125,001 → £6,000.05 (check rounding rule and record it).
- Reserve: bid below reserve → `reserve_met=false`; equal or above → `true`.
- Bidder masking: "Samantha Reeve" → "Samantha R."; single-word name → "Sam…"? define: first name + first letter of last name if present, else first name only.
- AuctionsService state guards: SCHEDULED→LIVE only at/after start; LIVE→ENDED_SOLD only with bid ≥ reserve; LIVE→ENDED_UNSOLD otherwise; no transitions from ENDED states.
- Zod schemas: listing validation rules from PRD story 3 (reserve ≥ starting, step range, date order, https image URL, no `.svg`, postcode format); auth password policy (8–200 characters, upper case, lower case, number, special character); role at registration limited to BUYER/SELLER/AGENCY (AGENCY needs an agency name), never ADMIN.

### API integration tests (real Postgres, real services, mocked Stripe HTTP)
- Auth: register buyer/seller, duplicate email (case-insensitive) → 409, weak password → 400, login wrong password → 401 generic, sign out revokes session, revoked/expired session → 401, cookie flags set (`HttpOnly`, `SameSite=Lax`).
- Access matrix from `SECURITY.md` as a parameterised table test: every route × visitor/buyer/seller-owner/seller-other/admin/system. Assert 401/403/404 as specified. Explicit IDOR tests: buyer A reads buyer B's payment; seller A edits seller B's listing; buyer reads draft listing by id; non-admin hits admin routes; admin tries to bid.
- Listings: draft → submit → admin approve creates SCHEDULED auction; reject requires reason and shows only to owner; editing blocked while PENDING_REVIEW/PUBLISHED; seller cannot read another's reserve; buyer/visitor responses never contain `reserve_price_pence` or seller email (search JSON for forbidden keys).
- Public browse: only PUBLISHED listings returned; status filter Live/Upcoming/Ended; text/type/beds/price filters; sort orders; pagination; empty result → 200 with empty list and total 0.
- Bids: valid bid saves LEADING, marks previous OUTBID, updates auction current bid/reserve_met; invalid bids 400; not live/ended 409; seller/admin 403; unauthenticated 401; late bid extends and increments extension_count; bid at exactly end rejected; concurrency test (two parallel bids) as above; no bid after ENDED_SOLD/UNSOLD.
- Auction end: scheduler/lazy finalisation transitions states once (idempotent), sets winner correct for sold/unsold, writes audit log; a bid racing with end results in either a valid accepted bid before end (with extension if late) or a rejection, never a bid on an ended auction. Verify the invariant: `current_bid_pence` equals highest LEADING bid amount, at most one LEADING bid per auction.
- Payments: only winner can create checkout (others 404/403); server computes amount ignoring any client amount; Stripe test key guard refuses live key at startup; webhook with invalid signature → 400 and no status change; valid `checkout.session.completed` → PAID once; duplicate webhook → 200, still PAID, one audit entry; webhook for unknown session → 200 ignored (or 404 logged) without crash; unpaid past 24 h → EXPIRED by job, checkout after expiry → 410; checkout session for cancelled payment can be retried while PENDING.
- Audit: approve/reject/end/payment actions each write exactly one row in the same transaction; audit failure rolls back the action (test by forcing the insert error or invalid payload); admin-only read; pagination/filter by action/date.
- Security headers: CSP, nosniff, frame options present on web responses; API rejects cross-origin mutation with 403 Origin check.
- Rate limits: login attempts beyond limit → 429; bid spam beyond limit → 429 (use small test override for limits via env, never disable in preview).

### End-to-end tests (Playwright, one browser project for the core journey; Chromium + Mobile Chrome/Safari widths for key pages)
1. **Golden journey:** seller registers → creates listing with sample image → submits → admin signs in, approves → listing appears as Upcoming, then Live (test can set auction times via API to start now) → buyer registers → opens property → places valid bid → sees "You are the leading bidder" → a second buyer bids → first buyer sees Outbid and gets the new minimum → first buyer bids higher within the last 2 minutes (test controls times) → sees "Extended to allow late bids" and a new end time → auction ends sold → winner sees "Pay reservation fee" and pays with test card 4242 → sees "Deposit paid"; non-winner does not see the pay button.
2. **Declined card:** winner uses 4000 0000 0000 0002 → stays on payment pending with a clear retry message, can retry and succeed.
3. **Invalid bid handling:** buyer types a bid below minimum → button/error explains new minimum and keeps typed value; off-grid bid shows acceptable amounts; server 409 race message shown when simulated.
4. **Auth and roles:** buyer opens `/seller` and `/admin` → 403 page; signed-out user clicks "Place bid" → sent to sign in and returns to the property; seller cannot see a bid button on own listing; visitor sees no bid form.
5. **Registration and listing validation:** empty submit shows field errors with text (not colour only); duplicate email shows clear error; reserve below starting bid rejected; image URL `http://` and `.svg` rejected.
6. **Seller dashboard empty state and labels:** new seller sees empty state; rejected listing shows the reason.
7. **Search, filters and empty state:** mobile viewport; filter to no matches → empty state with Clear filters; filtered URL is shareable and survives reload.
8. **Accessibility (axe):** run axe on home, listings, property detail, register, login, seller listing form, admin queue, payment result; assert zero serious/critical violations. Plus keyboard checks: skip link, open/close mobile menu with Escape, bid dialog focus trap and return focus, focus not hidden behind the mobile sticky bid bar, countdown has accessible text. Manual keyboard + screen-reader check for the golden journey before the boss review — not automated.
9. **Responsive checks:** golden journey core pages at 320 px, 375 px, 768 px, 1024 px, 1440 px; no horizontal scroll; main actions visible and usable; at 400% zoom on 1280 px (equivalent 320 CSS px) content reflows.

## Test fixtures and seed

- Factories create users with known roles, listings with all fields, and auctions in each state (SCHEDULED, LIVE, ended sold, ended unsold, reserve not met). Sample image URLs use `https://placehold.co/...` or another allowlisted sample host.
- A test helper `advanceAuction` sets start/end times directly on the test DB (allowed in test helpers only, never exposed by the API).
- Seed script is tested indirectly by the e2e run (uses `npm run db:seed` against the test DB) and must be idempotent.

## Coverage and quality gates

- Line coverage target: at least 80% for `apps/api/src/**/*.service.ts` and `packages/contracts`; at least 70% overall for `apps/api/src`. Web components are covered by e2e and key unit tests (bid panel minimum display, countdown formatting, form error rendering). Coverage numbers are a guide, not a goal; a rule without a test is not done.
- Required before merge: `lint`, `typecheck`, `test`, `build` pass, plus `test:e2e` for user-facing stories. If a check cannot run (e.g. no browser on the machine), say so and why; do not claim it passed.
- No test may be skipped silently. `test.skip` needs a comment with the reason and the linked open question/issue.

## Merge checklist

- [ ] Acceptance criteria and edge cases are covered (stories 1–9; see mapping above).
- [ ] Authorization and data isolation are tested where relevant (access matrix + IDOR cases; reserve price never leaks).
- [ ] Concurrency tests pass for bidding and auction ending.
- [ ] Tests, lint, type check, and build pass — or exceptions are documented.
- [ ] Critical behaviour was reviewed independently, including AI-generated tests (a fresh reviewer or subagent reads the tests against the PRD: do they test the rule or just the happy path?).
- [ ] Any changed behaviour or decision is reflected in PRD/ARCHITECTURE/DATABASE/SECURITY docs.
