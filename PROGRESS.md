# Progress — Gavel & Key

Status as of 29 December 2026. The original Gavel & Key static site is the main site at the repo root. Its dead Supabase data layer is replaced by a real API (NestJS + PostgreSQL/Prisma) built from the 8 planning docs. The earlier Next.js UI (`apps/web`) and the archived Supabase folder (`legacy/`) were removed from the tree on 31 Dec 2026; both stay in git history.

## What changed from the first version

- **Main site = original HTML/CSS/JS.** All original pages (`index.html`, `auctions.html`, `property.html`, `results.html`, `fees.html`, `sell.html`, `account.html`, `admin.html`, `how-it-works.html`) keep the plain setup. The look was rebuilt on 29 Dec 2026 (see "Redesign pass" below); the earlier Cormorant Garamond / Inter skin is replaced.
- **Data layer replaced.** `app.js` was rewritten to call the API at `/api/v1` through the same-origin proxy (`scripts/serve-site.mjs`, port 3000 → API port 4000). Supabase includes were removed. The old Supabase SQL, fallback data and check script stayed in `legacy/` until the 31 Dec 2026 cut; they are now in the V0 commit only.
- **Lot photos.** The API seed uses `/img/<name>.jpg`; the site server maps `/img/` to `assets/img/`, so the original photos show with no copies.
- **Fees.** The old 2% / 3% / £500 model is replaced with the documented example: buyer reservation fee 4.8% including VAT, minimum £6,000. Seller commission shows "agreed at instruction" (no seller fee in this demo).
- **New accounts form.** Buyers choose "Bid on properties"; sellers choose "Sell a property". Passwords need 10+ characters (docs rule).
- **Sell form.** Rebuilt to the API fields: title, address, town, postcode, type, bedrooms, tenure, EPC, bid step, guide price, starting bid, private reserve, auction start/end, description, optional https photo links or the sample image. Listings can be edited (`sell.html?edit=<id>`) and submitted for staff review.
- **Account dashboard.** My bids, won lots with "Pay reservation fee" (demo test checkout or Stripe test redirect), saved lots (browser watchlist), and seller listings with status, private reserve, highest bid, edit and submit buttons.
- **Staff panel.** Review queue with tabs (Pending review, Published, Rejected, Drafts), approve/reject with reason, recent audit log. Bidder ID checks and the old "close lot" button are gone; the server ends auctions itself.
- **Removed from the old site:** Supabase auth, identity verification form, proxy (max) bids, view counts, likes counter, legal pack uploads/download, "close lot" button. These are not in the V1 API (AML/document uploads are out of V1 scope in the docs; proxy bidding was not in the docs).
- **Copy updated:** home, how-it-works and fees pages now describe the real rules (2-minute soft close, 24-hour reservation fee payment, demo test payments).

## API and rules (unchanged from the doc-based build)

- **Seller:** register → create listing (draft, validation) → edit draft/rejected → submit for review (edits lock) → track status and private reserve.
- **Admin:** review queue → approve (lot number + scheduled auction) or reject with a reason → audit log. Double decisions return 409.
- **Public:** catalogue, lot detail with masked bid history; reserve and seller email never exposed.
- **Buyer:** bid with server checks; leading/outbid on "My bids"; winner sees "Pay reservation fee (example)" → checkout → "Deposit paid". Non-winners get 404.
- **Auction engine:** row-locked bids; bid in the last 2 minutes moves the end to bid time + 2 minutes; ended-sold creates a PENDING payment for the winner (24 h window).
- **Payments:** Stripe test mode when `sk_test_` keys are set; otherwise local demo test checkout (success or decline). Live keys are refused.
- **Safety:** bcryptjs cost 12, hashed session tokens, HttpOnly/SameSite=Lax cookie, same-origin check on changes, rate limits, CSP and security headers.
- **Seed (24 listings):** 20 live photo lots (8 houses, 7 flats, 5 bungalows), one per image in `assets/img/` so every photo is the cover of its own lot (lots 1-20). 3 ended demo lots on the sample image: The Old Chapel (sold, fee paid), Millbrook building plot (unsold) and The Willows (sold, buyer2's fee unpaid, used by the payment smoke test). 1 pending review. Totals: 24 rows; 20 live.

Demo accounts: `admin@example.com` / `demo-admin-pass-2026`; `buyer1@example.com`, `buyer2@example.com`, `seller1@example.com`, `seller2@example.com` / `DemoPass123!`.

## Commits

1. `chore: move first-version static site into legacy/` (first-step move, later reversed by commit 4)
2. `feat: build Gavel & Key full-stack site on the project docs`
3. (docs) `README` / `PROGRESS` / design notes
4. `feat: make the original Gavel & Key site the main site and connect it to the live API`
5. `feat(seed): one live lot per photo, houses, flats and bungalows`
6. `design: rebuild the main site as a photo-led auction house (home, catalogue, lot, results, fees, guides)`

## Checks run on 29 Dec 2026 (main static site + API)

| Command | Result |
| --- | --- |
| `node check.js` | Passed: fee (£350k → £16,800; £630k → £30,240; £100k → £6,000 minimum), money format, pound parsing, email check |
| `npm run lint` | Passed (0 errors) |
| `npm run smoke` | Passed: headers/CSP on the static site, cross-origin 403, seller draft → submit → edit lock, admin approve + 409, lazy go-live, bid rules/roles, parallel bid race, masked history, winner-only checkout, demo checkout decline then success, deposit paid, audit entries, site pages 200 |
| Browser (real Chromium tab) | Home showed live API lots + photos + timer; property page showed current bid £855,000, bid form and timer; **registered a buyer on `account.html`, placed a real bid (£860,000) — bid accepted, history showed "Browser T." masked, fee note £43,000**; account page showed "Leading" in My bids; **registered a seller, submitted "Browser Test Villa" on `sell.html` → submitted for review**; **logged in as admin, approved the listing in `admin.html` → "Approved: Browser Test Villa (Lot 10)"**, audit log rendered; after a DB reset, logged in as buyer2 and **clicked "Pay reservation fee £31,500" on Larchwood House → confirm → "Reservation fee paid", Deposit paid**; fees calculator (buyer £17,500 on £350,000; seller view), results page (sold/unsold cards) and catalogue filters/sort showed correct output. Network log on home showed only 200s. |

## Not verified / not built

- Seller "Edit" prefill and the Reject button were not clicked through in the browser (they call the same API endpoints covered by the smoke test).
- Real Stripe test-mode redirect and webhook were not run (no Stripe keys on this machine).
- 24-hour payment expiry and the scheduler's auction end are not covered by automated integration tests.
- Photo and legal-pack file uploads, proxy/max bids, identity (AML) checks, email receipts, seller fees at completion and common-password denylist are not built.
- The Next.js UI in `apps/web` was removed from the tree on 31 Dec 2026.
- Local changes are committed only; nothing was pushed to GitHub.

## Deviations from the planning docs (unchanged)

| Area | Doc plan | Implementation | Why |
| --- | --- | --- | --- |
| Brand | Placeholder "Auction House Demo" | Gavel & Key name, logo, navy/ivory/gold; redesign uses Bodoni Moda + Archivo | User's existing repo brand |
| Local Postgres | Docker Compose | `scripts/pg.mjs` + `embedded-postgres` (port 54329) | No Docker on this machine |
| Password hashing | Argon2id | `bcryptjs` cost 12 | Documented fallback; Windows build |
| Payments without keys | Stripe test keys | Labelled local demo checkout when `STRIPE_SECRET_KEY` is empty | Lets the whole journey run before keys are supplied |
| Tests | Jest + Playwright | Vitest units + `npm run smoke` + `node check.js` | One runner; Playwright deferred |
| Main front end | Next.js | Original static HTML/CSS/JS talking to the API | User chose to modify the existing site, not replace it |

## Redesign pass (29 Dec 2026)

After feedback that the site looked the same as the ZIP, the main static site was rebuilt in plain HTML, CSS and vanilla JS (no new dependencies). Skills loaded: `frontend-design`, `impeccable` (`new-work`, `craft-floor`), `brainstorming` (user said to build without questions).

- **Look:** navy ink, ivory and white paper, gold accent, live brick for closing clocks; Bodoni Moda display + Archivo UI; thin notice bar, white sticky header with active-page marks, card-based listings with white Lot plates, status pills and countdown chips, dark navy bid panel.
- **Home:** full-bleed featured photo hero with a live lot card (guide price, current bid, countdown), overlapping search deck (text, type, max price) that feeds the catalogue, service stats computed from live lots, property-type tiles with live counts (Houses 8, Flats 7, Bungalows 5), six soonest lots, four-step guide, fee band, seller band, new footer.
- **Catalogue:** filter sidebar (search, type, bedrooms, max price, clear), sort bar, count, result cards, filters and sort kept in the URL; empty state with a clear button.
- **Lot page:** breadcrumb, lot plate, key-fact strip, large photo, description, Buyer Information Pack sample list, bid history, three-bid-rule block, sticky bid panel (countdown that switches to "Closing soon", guide, current bid, bid count, min bid, fee estimate after a bid, save lot, fee line).
- **Results:** computed demo stats strip (3 closed, 2 sold, £815k total, 67% sell-through). **Fees:** calculator beside fee explainer. **How it works:** buyer and seller journeys plus six plain answers. **Sell / Account / Admin:** same functions, restyled.
- **Checks:** `npm run lint` 0, `npm run typecheck` 0, `npm test` (11 API + 3 web + `node check.js`) pass, `npm run smoke` SMOKE PASSED, then `npm run db:reset` back to the clean 24-listing seed. Browser (Chromium, 1280 px): home 6 cards + 20 lots stat + £9.6m + fonts loaded + 0 broken images; catalogue `?type=BUNGALOW` = 5 lots; lot pages 1 and 13 (all bid-panel IDs present); logged in as buyer1 and placed a real £710,000 bid on Skyline Penthouse (message, current bid, 2 bids, min £720,000, fee estimate £35,500, history updated); results stats correct; fees calculator £17,500 on £350,000; how-it-works 10 steps + 6 answers; sell form defaults filled; mobile 390 px home + menu open with no horizontal scroll. DB reset after the browser bid.

## Design skill review and polish pass (29 Dec 2026)

Five community skills were looked up and checked against the main static site:

| Skill | What it is | Used? |
| --- | --- | --- |
| Hallmark (nutlope/hallmark) | Design skill with an anti-AI-slop linter (`sloplint`) and Floor rules | Yes. Ran `sloplint` on the HTML pages and `site.css`, then fixed the Floor issues: gold text and gold buttons contrast (AA on ivory and on gold), pure `#fff` removed, `prefers-reduced-motion` fallback, `overflow-x: clip`, `:focus-visible` outlines, animated nav underline via transform, `:active` state, heading order (h4/h5 → h3), meta descriptions on every page. |
| Unslop (heydamir/unslop) | UI polish skill: audit, then light polish keeping the brand | Yes, light polish. Removed glyph icons from controls (heart, ☰), 4px spacing rhythm fixes, tabular numbers on stat figures, `text-wrap: balance` on headings. |
| Astryx (meta/astryx) | Meta's React 19 + StyleX design system and CLI | No. The main site is plain HTML/CSS/JS; adopting it would mean a React rewrite, not a polish. |
| 21st MCP (21st.dev, formerly Magic MCP) | MCP server / CLI for a React component catalogue and UI checks | No. Needs an MCP client and account; components are React and do not fit the plain static main site. |
| Hairline (lucasmarkes/hairline) | Isometric line figures that react to the pointer, with a figure-drawing skill | No. Decorative interactive art; would add motion and weight that do not fit the classic Gavel & Key look. |

Brand choices kept on purpose (the linter calls them tells, but they are the original Gavel & Key design): tracked uppercase eyebrows, the italic gold word in the hero, arrow glyphs in button labels, body em dashes.

Remaining linter floor items after the pass are only those brand choices, colour literals outside tokens (rule 48, left for a later token pass) and Hallmark's own CSS stamp comment.

## Gap-study build (29 Dec 2026)

Everything in `SITE_IMPROVEMENTS.md` that can be built honestly in a demo was built in this pass (plain HTML/CSS/JS, no new dependencies).

- **New pages (14):** `calendar.html` (auction diary: closing-soon days, opening-next days, .ics download), `buying.html` (6 stages), `selling.html` (7 stages), `valuation.html` (valuation request form), `faq.html` (15 answers), `glossary.html` (20 terms), `about.html` (team sample, "what we check" and "what we do not claim"), `contact.html` (demo phone/email, message form, fraud warning), `partners.html` (estate agent proposition, no partner programme claimed), `insights.html` (3 notes), `terms.html`, `privacy.html`, `complaints.html`, `cookies.html` (all marked sample, last updated 29 December 2026).
- **Lot page:** key features, property facts (council tax band; lease years, ground rent, service charge for leasehold), Buyer Information Pack with 5 sample documents in a preview dialog, dated addendum warning and auctioneer's note, named lot contact, viewing request form, "total cost if you win" SDLT calculator, "Add to calendar (.ics)", save lot to the account watchlist, bid confirm dialog with the full example cost breakdown, auto-bid (maximum) box, register-to-bid box with sample ID check.
- **Bidding rules:** bidding on a lot needs an approved bidder registration for that lot (`BIDDER_NOT_REGISTERED`, 403). Registration stores only the ID type and the last 4 characters; approval is instant in this demo. Auto-bid: private maximum per lot on the bid-step grid; one server step answers a competing bid, ties go to the incumbent manual bidder or the earlier auto-bid; the maximum is visible only to its owner (`GET /auctions/:id/auto-bid`).
- **Data (migration `0002_engagement`):** 12 new listing columns; new tables `watchlist_items`, `bidder_registrations`, `auto_bids`, `enquiries`. Watchlist moved from browser storage to the server.
- **Enquiries:** one table for VIEWING / VALUATION / CONTACT; public POST rate-limited; staff panel lists them and can mark handled / reopen.
- **Catalogue and results:** status filter (live / upcoming / all), results filters (type, outcome, year, sort), cards/table toggle. Seed now has 26 listings: 20 live photo lots, 2 ended sold, 1 unsold, 2 upcoming (Riverside Mews House, The Coach House), 1 pending review; 3 demo buyers pre-approved to bid on all published lots.
- **Fees:** stamp duty calculator on fees page and lot page (England and Northern Ireland rates from 1 April 2025: standard, first-time buyer, additional home +5 points; excludes the 2% non-resident surcharge; estimate only).
- **Nav/footer:** nav = Auctions, Calendar, Buying, Selling, Fees, Results; footer columns Buy at auction / Sell with us / Help and company plus legal links (Terms, Privacy, Complaints, Cookies, Fraud warning).

### Checks run on 29 Dec 2026 (gap-study build)

| Check | Result |
| --- | --- |
| `node --check app.js`, `node check.js` | Passed (check.js now also tests the SDLT helper: £300k standard 500,000p, £400k first-time 500,000p, £1m additional 937,500p, £40k minimum fee) |
| `npm run lint` | Passed, 0 errors |
| `npm run typecheck` | Passed (contracts, API, web) |
| `npm test` | Passed: 22 API tests (incl. SDLT, auto-bid helper, new schemas) + 3 web tests + check.js |
| `npm run smoke` | SMOKE PASSED: adds bidder-registration gate, auto-bid (follower bids minimum, proxy answers once, privacy checks, bid above max not answered, cancel), watchlist, enquiries (guest viewing + valuation, admin list/handle, buyer 403), audit entries and all new pages returning 200 |
| `npm run db:reset` | 26 listings seeded after the browser session |
| Browser (real Chromium tab, 1280 px and 390 px) | Lot 101: facts, 5 pack previews (dialog opens/closes), addendum callout, SDLT panel (£300k → fee £15,000, SDLT £5,000), viewing form submitted → staff panel shows it and "Mark handled" works; guest sees register prompt; registered a new buyer → returned to the lot via `?next=`, register-to-bid with sample ID (Passport ending 3456) → bid controls appear; placed a real bid (£870,000) through the preview + confirm dialog (fee £43,500, total to pay £913,500, SDLT estimate £33,500, total cost £947,000) → bid accepted, masked history; set auto-bid £950,000 → active; cancelled it; save lot → "Saved — remove from watchlist"; account shows Bidder checks, My bids, Watchlist; catalogue status filter (live 20 lots, upcoming 2 incl. Riverside Mews House); results filters (unsold → 1) and table view (3 rows); calendar diary rendered; fees SDLT form (£400k first-time → £5,000, total £425,000); contact form submitted and saved; staff panel as admin shows pending listing, 3 enquiries, audit log (`bidder.registered`, `bid.placed`, `autobid.set`, `autobid.cancelled`, `enquiry.received`); buyer account blocked from staff panel. Mobile 390 px: no horizontal scroll on home, calendar, faq, buying, fees, results, auctions, valuation, cookies, contact, lot page; FAQ accordion toggles; all 22 pages return 200 with no duplicate ids, no unlabelled inputs and no broken internal links. |

### Not checked / not built in this pass

- Not re-tested in the browser: sell form with the new optional fields (council tax band, features, lease years, ground rent, service charge — verified in code only), valuation form submit (same handler as the tested contact/viewing forms), auto-bid competing two-buyer UI flow (API and smoke cover it), and the new pages at widths between 390 and 1280 px beyond the overflow checks.
- Not built (and not claimed anywhere on the site): real ID/AML verification, email alerts or saved-search alerts, Buy It Now / pre-auction offer formats, real legal pack uploads, real payments, partner programme.
- No trade-body membership (TPO, Propertymark, RICS) is shown or claimed; legal and trust pages are clearly labelled sample/demo.

## Version 2 — "Launch Edition" (31 Dec 2026)

Goal: remove the reasons the boss cannot call the demo launch-ready. No fake memberships: the new
trust pages say clearly that the company holds none yet and list what a live business must have.

- **Uploads (built):** seller/agency can upload photos (JPG/PNG/WebP, max 5 MB) and PDF legal pack
  documents (max 10 MB) on `sell.html`. Files are sniffed by first bytes (not by name), stored in
  the upload folder (`UPLOAD_DIR`, default `apps/api/uploads`, git-ignored) and served at
  `GET /api/v1/files/<name>`. Photos feed the lot gallery; PDFs replace the sample pack list on
  the lot page. Demo storage is local disk; a live service would use object storage.
- **Emails (built, demo outbox):** outbid alert, auction won, Buy It Now, payment receipt and
  password reset messages are stored in `email_outbox` and shown in the staff panel ("Email outbox
  (demo)"). If `RESEND_API_KEY` is set, the same text is sent through Resend; no new dependency.
- **Password reset (built):** "Forgot your password?" on `account.html` → one-use link (1 hour) →
  new password with the same policy → old sessions signed out. In demo email mode (no provider
  key) the page shows the link with a clear "Demo email mode" label.
- **Trust pages (built, sample/placeholder):** `bidder-code.html`, `disclosures.html`,
  `acceptable-use.html`, `client-money.html`. Footer legal row updated. `client-money.html` and
  `disclosures.html` state that no redress or CMP membership is held or claimed, and list what a
  live launch needs (redress, CMP, HMRC AML, company details).
- **Buy It Now (built):** optional fixed price per listing (`buyNowPence`, at or above the
  reserve). A registered bidder can take a live lot before any bid is placed at
  `POST /api/v1/auctions/:id/buy-now`; the lot ends sold, the example fee is then due. It closes
  once the first bid is placed. Seed sets it on lots 2, 4 (already has a bid, so closed), 8, 11, 14, 19 and 24.
- **Preview link (prepared, not deployed):** `DEPLOY.md` holds the steps and env vars; API supports
  `API_HOST`, the site proxy supports `API_URL`, and `ALLOW_DEMO_SEED` / `ALLOW_DEMO_CHECKOUT`
  let the seed and demo checkout run when `NODE_ENV=production` on a demo host. Needs the user's
  hosting account — not run by the assistant.
- **Migration `0005_v2_launch`:** `listings.buy_now_pence`, `listings.pack_documents`, tables
  `email_outbox`, `password_reset_tokens`.
- **Not in V2:** real Stripe keys/test run (removed from scope by the user), real email provider
  key, object storage for uploads, redaction of uploaded PDFs, real AML/ID checks.
- **Not changed:** seller-side edit prefill for the new upload lists is built in code and not yet
  clicked through in a browser; design and fee rules are unchanged.

## Ponytail cut (31 Dec 2026)

Removed two unused parts from the tree; no change to the main site or the API.

- Deleted `apps/web/` (earlier Next.js UI, 20 routes). The running site never used it: the
  site server on :3000 serves the root HTML, and `DEPLOY.md` does not use it. It stays in
  git history (Version 1 commit).
- Deleted `legacy/` (9 old Supabase files from Version 0). It stays in git history (Version 0 commit).
- `package.json`: removed `dev:next` and `test:web`; `build`, `typecheck` and `test` now cover
  contracts + API + `node check.js`; removed the two web-only ESLint plugins. `package-lock.json` updated.
- `eslint.config.mjs`: removed the React/JSX rules and web ignores.
- Docs updated: README, CODE_MAP, ARCHITECTURE (merged two duplicated "Implementation layout"
  blocks), AGENTS, CODE_STYLE, TESTING, DESIGN_SYSTEM, ROADMAP (note that it is a historical plan).
- Size: code files 114 → 69; code lines 17,941 → 12,106; tracked files 189 → 119.

Checks after the cut: `npm run lint` 0 errors; `npm run typecheck` passed; `npm test` passed
(25 API tests + `node check.js`); `npm run build` passed. Not run: `npm run smoke` (the site
server and API were not running), and no browser look (no UI code changed).
