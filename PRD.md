# Product Requirements

> Status: approved working baseline for the demo. Name is a placeholder.
> Last updated: 2026-12-28

## Product

- **Name:** Auction House Demo (placeholder — the final name is not decided; the boss will choose it).
- **Problem:** The company wants to see how a property auction website works before it commits to a real build. There is an existing company website, but it has not been shared with the builder. This project is a working demo built from scratch, not the production system.
- **Users:**
  - **Visitors** — the public, browsing properties without an account.
  - **Buyers** — members of the public in England who register to bid on properties.
  - **Sellers** — people who list a property directly on the site (demo assumption; the real business model is not confirmed).
  - **Admin** — the builder, who reviews listings and can see all bids.
- **Outcome:** A visitor can find a property. A seller can list one. An admin can approve it. A buyer can register, bid, win, and pay a reservation fee in Stripe test mode. The boss can follow this full journey end to end on a preview link.

## Scope

### Must have

1. Public property listings with search and filters.
2. Seller account and listing form (with an image URL field and sample photos).
3. Buyer account and bid placing.
4. Auction rules: starting bid, minimum bid step, hidden reserve price, and a timer that extends when a late bid arrives.
5. Stripe test-mode deposit ("Buyer reservation fee — example") paid by the winner.
6. Admin review of listings (approve or reject) and a view of all bids.
7. Email and password sign-in for all three roles. (No email sending in the demo.)
8. Fully responsive layout on phones, tablets and desktops.
9. Baseline accessibility to the WCAG 2.2 AA target.

### Non-goals (explicitly NOT built now)

- Real payments, real Stripe account, real money or refunds.
- Email sending: no verification emails, no password reset email, no outbid alerts.
- Partner estate-agent accounts. Listings come from direct sellers in this demo.
- Identity checks, anti-money-laundering checks, proof of ownership, solicitor or legal packs.
- Automatic bidding (proxy bids), phone bidding, buy-it-now prices, live video auctions.
- Maps, saved/favourite properties, messaging between users, alerts.
- Real photo uploads from a device (image address field + sample images only).
- Native mobile apps, multi-language, dark mode, blog or marketing pages.
- Search engine optimisation work, analytics, cookie banners.
- A production launch. The demo must never take real money or real personal data at scale.

### Constraints

- **Team:** one builder, with AI coding help.
- **Time:** finish as soon as possible. The plan targets a working end-to-end demo in about 4 weeks, with the core journey usable earlier. Cut features from the bottom of the must-have list if time runs short; never cut the bid rules or access checks.
- **Market:** England. English language. GBP only. All money stored as integer pence, never floats.
- **Devices:** all screen sizes. Mobile-first, responsive from 320 px wide up to large desktop.
- **Stack:** 29 plain HTML pages at the repo root (plain CSS/JS, no build step); NestJS + TypeScript API; PostgreSQL + Prisma; Redis optional; Stripe test mode only. (Updated 31 Dec 2026: the planned Next.js UI was removed; see ARCHITECTURE.md.)
- **Hosting:** local development first. A preview link is added only when the full journey works. No production data.
- **Legal:** demo content only. Sample properties and photos must be used with permission or be clearly synthetic. The example fee must be labelled "Example only — not final" everywhere it appears.
- **Accessibility:** WCAG 2.2 AA target (see DESIGN_SYSTEM.md).
- **Boss inputs still unknown:** final name, real business model, real fee values, whether an existing brand must be matched. The demo proceeds with the assumptions above and marks them as assumptions in the report.

## User stories

### 1. Browse and search listings (visitor)

As a visitor, I want to browse and filter properties so that I can find a property to bid on.

Done when:
- [ ] The home/listings page shows published properties as cards with a photo, title, address area, bedrooms/property type, guide price, status (Upcoming / Live / Ended) and, for live auctions, a countdown.
- [ ] Search and filters work: text search (title or postcode area), property type, minimum bedrooms, guide price range, and auction status (Live, Upcoming, Ended). Sort options: ending soonest, guide price low→high, newest.
- [ ] Draft, pending-review, rejected and withdrawn listings never appear to the public.
- [ ] Filter and page state is kept in the URL so a filtered view can be shared or refreshed.
- [ ] Each card links to the property detail page, which shows description, details, image gallery, auction times, current bid, bid history and fees.

Edge cases:
- **Empty state:** no property matches the filters → clear message, "Clear filters" button, and the list of available filters stays visible.
- **Failed action:** listing request fails → error message with a retry button; no broken cards or endless spinner.
- **Access denied:** a visitor opening a draft or pending listing URL gets "not found" (404), not the listing content.
- **No bids yet:** the detail page shows the starting bid and "No bids yet".
- **Auction ended:** the page shows the result (Sold or Unsold) and the winning amount if sold; bidding controls are hidden.

### 2. Seller registers and signs in (seller)

As a seller, I want an account so that I can list my property.

Done when:
- [ ] A visitor can register with full name, email and password, choosing the Seller role. Buyers choose Buyer. Admin accounts are never created through public sign-up.
- [ ] Email must be valid and unique (case-insensitive). Password must be at least 10 characters.
- [ ] After registration the user is signed in and goes to the seller dashboard.
- [ ] Sign out works and ends the session. A signed-out user cannot open seller or admin pages.

Edge cases:
- **Empty state:** new seller dashboard shows an empty state with a "Create your first listing" button.
- **Failed action:** duplicate email → clear inline error "An account with this email already exists"; wrong email or password on login → one generic error, never saying which one was wrong.
- **Access denied:** opening a seller page as a buyer → 403 page; opening an admin page as a seller or buyer → 403 page; logged-out user sent to sign in.
- **Password paste:** pasting a password and using browser password managers works (WCAG 3.3.8).
- **Too many attempts:** repeated failed logins are rate-limited and show a clear wait message.

### 3. Seller creates a listing (seller)

As a seller, I want to create a property listing so that buyers can see my property.

Done when:
- [ ] The form collects: title, full description, address line 1, address line 2 (optional), town/city, postcode, property type (House, Flat, Bungalow, Land, Commercial, Other), bedrooms (0–20), tenure (Freehold / Leasehold / Not applicable), EPC rating (optional, A–G), guide price (GBP), starting bid (GBP), reserve price (GBP), bid step (GBP), auction start date/time and end date/time, and one or more image URLs.
- [ ] Sample images are offered when a seller does not add an image URL.
- [ ] Server-side validation rejects: missing required fields, negative or non-whole-pound amounts, reserve below starting bid, starting bid above guide price (warning on guide price only if clearly stated), step outside £100–£10,000, end time earlier than start time, auction shorter than 1 day or longer than 30 days, invalid or non-https image URLs, bad postcode format.
- [ ] The seller can save a draft, edit it, and submit it for review. Submitted listings are locked from editing until the admin decides.
- [ ] The reserve price is visible to the owning seller and the admin only. It is never sent to buyers or the public API.
- [ ] The seller dashboard lists the seller's own listings with their status and any rejection reason.

Edge cases:
- **Empty state:** no listings → empty state with a create button; no image URL → sample image is used and marked in the form.
- **Failed action:** server rejects input → field-level errors with how to fix each one, and the form keeps what the user typed; network failure keeps the draft.
- **Access denied:** a seller cannot view or edit another seller's listing (403 or 404); a buyer cannot create listings (403).
- **Reserve privacy:** API response tests confirm reserve price is absent for buyers and visitors.
- **Dates in the past:** start time in the past is allowed only while the listing is a draft; submitting for review with a past start time is rejected.

### 4. Admin reviews listings (admin)

As an admin, I want to review submitted listings so that only complete, safe content goes live.

Done when:
- [ ] Admin sees a queue of listings with status Pending review, newest first, with all listing fields and the seller's name/email.
- [ ] Admin can Approve (which creates the auction in SCHEDULED state) or Reject with a required reason. Every decision is written to the audit log.
- [ ] Approved listings appear publicly as Upcoming (before start) or Live (from start time). Rejected listings show the reason to the owning seller only.
- [ ] Admin can see every auction with current highest bid, bid count, reserve-met flag and all bids (bidder name/email, amount, time).
- [ ] Admin can adjust the bid step before approval only.

Edge cases:
- **Empty state:** no pending listings → "Nothing to review" message.
- **Failed action:** approving an already-approved or already-decided listing returns a conflict error; the UI refreshes the queue and shows the current state.
- **Access denied:** non-admin users get 403 on every admin route, including the API.
- **Listing with no bids at end:** ends as Unsold; no winner, no deposit.
- **Admin cannot bid:** admin accounts get 403 if they try to place a bid.

### 5. Buyer registers, signs in and views property/bid history (buyer)

As a buyer, I want to see full property details and the bid history so that I can decide my bid.

Done when:
- [ ] A buyer can register with the Buyer role and sign in with the same rules as story 2.
- [ ] The property detail page shows the guide price, starting bid, current bid, "Reserve met / Reserve not met" (never the reserve amount), time left, bid history (masked bidder names, amount, time), and the fee notice next to the price.
- [ ] Bid history is newest first, shows the last 50 bids, and clearly marks the highest bid as "Leading bid".
- [ ] The buyer dashboard shows auctions the buyer has bid on, with the buyer's status: Leading, Outbid, Won, Lost, or Deposit paid.

Edge cases:
- **Empty state:** no bids yet → "No bids yet. Be the first to bid at £X."
- **Failed action:** data fails to load → error panel with retry; stale data refreshes on retry.
- **Access denied:** the buyer only sees auction data, never reserve prices or other users' emails or addresses.
- **Own data only:** the buyer dashboard lists only that buyer's own bids.

### 6. Buyer places a bid (buyer)

As a buyer, I want to place a bid so that I can try to win the property.

Done when:
- [ ] The bid panel shows: current bid (or starting bid if none), minimum acceptable bid, a bid input with −/+ step buttons, a fee summary (example fee, marked), and a "Place bid" button.
- [ ] Minimum acceptable bid = starting bid when there are no bids; otherwise current highest bid + bid step. A bid must be at least this amount and must sit on the step grid: (bid − starting bid) is a whole multiple of the step.
- [ ] The server re-checks everything inside one database transaction: auction is LIVE, now is before end time, bidder is a signed-in BUYER, bidder is not the seller of that listing, amount is valid. The auction row is locked so two bids cannot both win.
- [ ] On success: the bid is saved, the previous highest bid is marked Outbid, the auction's current highest bid and reserve-met flag are updated, and the buyer sees a confirmation: "You are the leading bidder" plus a link to their dashboard.
- [ ] If the bid arrives within 2 minutes of the current end time, the auction end time becomes the bid time + 2 minutes (reset), with no cap. The original end time and the extension count are kept. The page shows "Extended to allow late bids" and the new time.
- [ ] The bidder's display name in public bid history is masked (first name + last initial, e.g. "Sam R.") and never shows the email.
- [ ] A visitor who clicks "Place bid" is sent to sign in and returns to the property page afterwards.

Edge cases:
- **Empty state:** first bid on an auction accepts exactly the starting bid or a valid higher step amount; UI shows the starting bid as the minimum.
- **Failed action:** bid below minimum, off the step grid, auction not live, auction ended, or a newer bid arrived first → HTTP 400/409, clear message with the new minimum acceptable bid (e.g. "New minimum bid: £151,000"), and the panel refreshes. Nothing is saved on failure.
- **Access denied:** seller cannot bid on own listing (403); admin cannot bid (403); logged-out user gets 401 and is sent to sign in; buyer cannot bid as another user.
- **Late bid boundary:** a bid at 2 minutes 0 seconds before the end extends the auction; a bid at exactly the end time or later is rejected; after an extension, a second late bid resets the timer again.
- **Reserve:** bids equal to or above the reserve set reserve met; below it stays not met. The buyer still sees "Reserve not met" and may bid up. Reserve amount is never returned.
- **Concurrency:** two bids submitted in the same second result in exactly one winner; the loser gets a 409 with the new minimum.
- **Refresh:** the page refreshes bid data at least every 5 seconds while open on a live auction, without losing the typed bid amount.

### 7. Auction ends and winner is decided (system)

As the business, I want the auction to end fairly so that the result is clear and correct.

Done when:
- [ ] A started auction shows Live; an ended auction shows Ended. A periodic check (every 30 seconds) and every read of the auction transition SCHEDULED → LIVE at start time and LIVE → ENDED at end time.
- [ ] Ending is done once only, inside the same row lock used for bidding, so a bid cannot be accepted after the end time.
- [ ] If there is at least one bid and the highest bid is ≥ reserve → auction ends ENDED_SOLD, listing status ENDED, winner = highest bidder, winning bid saved.
- [ ] If there are no bids or the highest bid < reserve → auction ends ENDED_UNSOLD, no winner, no deposit.
- [ ] The seller sees Sold and the winning amount, or Unsold. Buyers see Sold/Unsold and, if they won, a "Pay reservation fee" button.
- [ ] `audit_log` gets an entry for the auction result.

Edge cases:
- **Empty state:** auction with zero bids ends Unsold, not as an error.
- **Failed action:** if the end job crashes or is late, the next request or job run finalises the auction correctly; the public page shows "Ending…" for a few seconds, never accepts a bid after end time.
- **Access denied:** only the winner sees the payment button; other buyers see the result but cannot open checkout.
- **Clock source:** all comparisons use the server and database clock, never the browser clock.

### 8. Winner pays the reservation fee (winner, Stripe test mode)

As the winning buyer, I want to pay the reservation fee so that my win is confirmed in the demo.

Done when:
- [ ] Within 24 hours of winning, only the winner can start a Stripe Checkout session. Fee = 4.8% of the winning bid including VAT, minimum £6,000, shown as "Buyer reservation fee (example) — Example only, not final" next to the guide price and in the bid panel before bidding, and in the payment summary.
- [ ] The checkout line item says "Buyer reservation fee (example) — test mode" and the total is calculated on the server in pence. The client cannot send the amount.
- [ ] Stripe runs in test mode only. No real card data touches our servers; the winner is sent to Stripe Checkout and returned to the site.
- [ ] The Stripe webhook (`checkout.session.completed`) is verified with the webhook secret and is idempotent: a payment is marked PAID once, then the auction shows "Deposit paid".
- [ ] A payment record exists from checkout creation with status PENDING, becomes PAID on the verified webhook, or EXPIRED if unpaid after 24 hours.
- [ ] Test card 4242 4242 4242 4242 succeeds; 4000 0000 0000 0002 declines and the payment stays PENDING with a clear message and a retry button.
- [ ] Non-test keys in the environment make the API refuse to start (safety guard).

Edge cases:
- **Empty state:** before the auction ends, no payment button appears.
- **Failed action:** cancelled checkout → payment stays PENDING, buyer can try again before the deadline; webhook delayed → page shows "Payment processing" and refreshes until the status changes; duplicate webhook → no duplicate PAID update; payment after the 24-hour deadline → rejected with 410 Gone.
- **Access denied:** a non-winner, visitor, seller or admin gets 403 or 404; another buyer's payment id is never usable (IDOR test).
- **Unpaid winner:** after 24 hours the payment becomes EXPIRED and the auction shows "Winner did not pay deposit (demo)". No automatic resale in this demo.
- **No real charge:** a test with a live key must fail fast at startup.

### 9. Admin views audit log (admin)

As an admin, I want to see a record of key actions so that I can check what happened.

Done when:
- [ ] The audit log records: listing approve/reject, bid placed, auction ended (sold/unsold), payment status change, admin login? (not needed). Each row has actor id (or "system"), action, entity type, entity id, short JSON details, and timestamp (UTC).
- [ ] Admin can open the audit log and filter by action and date; newest first, max 200 rows per page.

Edge cases:
- **Empty state:** no entries → clear message.
- **Failed action:** audit write failure does not silently pass; the related admin decision and audit write happen in the same transaction.
- **Access denied:** only admin can read the audit log; bids and payments never write secrets or full emails into the details.
- **Immutable:** no API route edits or deletes audit rows.

## Assumptions (must be confirmed by the boss)

- Direct seller model (sellers list on our site). The iamsold model uses partner estate agents.
- Buyers are the public in England, signing up themselves.
- A buyer reservation fee of 4.8% including VAT with a £6,000 minimum is an example only.
- No email verification or password reset in the demo.
- The final name and brand are not decided.

## Open questions

| # | Question | Owner | Next step |
| --- | --- | --- | --- |
| 1 | Final project name and domain | Boss | Ask at review; placeholder used until answered |
| 2 | Direct sellers or partner estate agents | Boss | Ask; demo uses direct sellers |
| 3 | Real fee amounts and who pays | Boss | Ask; demo shows example fee only |
| 4 | Brand colours/logo from the existing site | Boss | Ask; demo uses its own design system |
| 5 | Must the demo match any existing site? | Boss | Confirm at review |
| 6 | Who checks seller identity and property ownership (AML) | Boss | Post-demo report; not built |
| 7 | Preview host choice and budget | Builder | Decide before step 8 of the build; check current prices |
