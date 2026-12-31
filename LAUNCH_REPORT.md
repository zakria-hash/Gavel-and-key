# Gavel & Key — Launch Report

Date: 31 December 2026. Covers Version 2 ("Launch Edition") and the code audit fixes.

Gavel & Key is a working demo of a UK property auction website. It is ready to show.
It is not yet a real business website. This report lists what is ready, what V2 added,
and what a real launch needs.

---

## 1. What is ready now (demo-ready)

- **Full site:** 29 plain HTML pages. Home, catalogue, lot page, results, fees, guides,
  legal pages, sell, account, agency, staff panel.
- **Working API:** NestJS + PostgreSQL (Prisma). Base path `/api/v1`. Five migrations.
- **Real user flows:**
  - Seller registers, creates a listing, edits it, submits it for review.
  - Staff approves (lot number + auction window) or rejects with a reason.
  - Buyer registers, passes the sample bidder check, bids with server-side rules.
  - 2-minute soft close. Server ends auctions itself.
  - Winner pays the example fee. 24-hour payment window.
  - Auto-bid (private maximum), watchlist, viewing and valuation requests.
- **V2 features:**
  - Photo uploads (JPG/PNG/WebP, max 5 MB) and PDF legal pack uploads (max 10 MB).
    Files are checked by their first bytes, not by name.
  - Email outbox for outbid, won, Buy It Now, receipt and password reset messages.
  - Password reset: one-use link, 1 hour, old links cancelled, sessions signed out.
  - Buy It Now price on selected lots. Closes once the first bid is placed.
  - Four trust pages (all labelled placeholder).
- **Security baseline:** bcryptjs cost 12, hashed session tokens, HttpOnly cookie,
  same-origin check on changes, rate limits, CSP and security headers, live Stripe
  keys refused, secrets kept out of the repo.
- **Tests:**
  - `npm run test:api`: 26 API unit tests pass.
  - `node check.js`: site maths checks pass.
  - `npm run smoke`: full journey over HTTP passes, including the Buy It Now race.
  - `npm run lint`: 0 errors. `npm run typecheck`: passes.
- **Seed data:** 26 realistic UK lots, demo accounts for admin, buyers, sellers, agency.
- **Audit (31 Dec 2026):** 4 bugs found and fixed. Tests added for each.
- **QA audit (31 Dec 2026):** 15 more bugs found (6 confirmed, 9 suspected). All 15 are
  fixed and re-checked with real HTTP calls and browser checks. See `BUG_REPORT.md`.

### Not yet verified

- The parallel approval, parallel checkout and cross-IP login lockout fixes were not
  re-run at runtime.
- Real Stripe redirect and webhook were not run (no Stripe keys on this machine).
- No public URL yet. The site runs on `127.0.0.1:3000` only.

---

## 2. What improved from V1

| Area | V1 | V2 |
| --- | --- | --- |
| Photos | Photo links only | Real file uploads, stored and served by the API |
| Legal pack | 5 sample documents only | Seller can upload PDF documents; they replace the sample list |
| Emails | None | 5 email types in a demo outbox; real sending when `RESEND_API_KEY` is set |
| Password reset | Not built | One-use link flow with token invalidation |
| Buy It Now | Not built | Optional fixed price per lot, race-safe |
| Trust pages | Sample terms, privacy, complaints, cookies | Adds bidder code, disclosures, acceptable use, client money protection |
| Legal honesty | No fake memberships | Pages state clearly that no redress or CMP membership is held |
| Pages | 25 | 29 |
| Audit fixes | — | See below |
| Deploy | Local only, no guide | `DEPLOY.md`, `API_URL` proxy, `TRUST_PROXY`, demo flags for production |
| Tests | 22 API tests | 26 API tests; smoke covers response shapes, reset invalidation, Buy It Now race |

### Audit fixes (31 Dec 2026)

1. **Upload check:** `sniffUpload` rejected short files that are valid (for example a
   small JPEG). Fixed. Unit test added.
2. **Upload type header:** browser gave the wrong type for some files (e.g. WebP, PDF).
   Added an extension fallback.
3. **Password reset:** old reset links stayed valid. Now a new link cancels older ones.
4. **Reverse proxy:** API had no trust proxy setting, so behind a host proxy all
   visitors shared one IP for rate limits. Added `TRUST_PROXY=1` support.

---

## 3. What a real business launch needs

### Must have before taking real money

1. **Public hosting and domain.** A managed Postgres, the API service and the site
   service on one host. Steps are in `DEPLOY.md`. Needs your hosting account.
2. **Real payments.** The demo checkout is not real. Needs a Stripe account, live keys
   (the code currently refuses them on purpose), webhook setup, a test run in test
   mode, refunds and payout process. Card data never touches the site.
3. **Real email sending.** Set `RESEND_API_KEY` (or another provider) and verify the
   sending domain. Add email verification for new accounts.
4. **Legal and regulatory (England):**
   - Register the company. Publish company number, VAT number and registered office.
   - Join a redress scheme (for example The Property Ombudsman) before trading.
   - Join a government-approved Client Money Protection scheme if you hold client money.
   - Register with HMRC under the money laundering rules.
   - Register with the ICO and pay the data protection fee.
   - Have a solicitor write the real terms, privacy notice, complaints procedure and
     auction conditions. Replace the samples.
5. **Real ID and AML checks.** The current bidder check only stores ID type and last
   4 characters and approves instantly. A live service needs real identity checks.
6. **Set real fees.** The fee is 4.8% including VAT, minimum £6,000, labelled "example
   only". The business must decide the real fee and terms, and add seller commission.

### Should have for a reliable service

7. **Object storage for uploads.** Local disk on a host is lost on redeploy. Use
   S3 or similar. Redact personal data in public PDFs.
8. **Operations:** backups, monitoring, error logging, uptime checks, and a plan for
   a failed payment or a disputed lot.
9. **Scheduler reliability.** Auction end and the 24-hour payment expiry must run on
   time in production. Add integration tests for both.
10. **Rate limits on more than one server.** Limits are kept in memory now. Use a
    shared store (e.g. Redis) if you run more than one API instance.
11. **Staff tools:** pagination for admin lists, more audit views, a way to handle
    disputes and refunds.
12. **QA before launch:** click through every V2 screen in a browser, run a real Stripe
    test-mode payment, add browser tests (Playwright) and an accessibility check, and
    get a security review.

### Nice to have later

- Partner programme for estate agents.
- Saved-search alerts and email receipts for every step.
- Live market data (current rates and rents are labelled estimates).
- Real team details and photos (current ones are samples).

---

## 4. Bottom line

- **Ready for the boss:** yes. The demo shows a complete journey: list, review,
  publish, bid, win, pay (test), with uploads, emails and reset built in.
- **Ready for real customers:** no. It needs hosting, real payments, real email,
  legal registrations and documents, real ID checks, and real business fees.
- All work is committed and pushed to `main`.
