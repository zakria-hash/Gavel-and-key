# Gavel & Key — Gap Study and What to Build Next

> **Status (29 Dec 2026):** built. All items listed in this note that can be built honestly in a demo are now live on the main site; see `PROGRESS.md` → "Gap-study build" for what was added, what was checked and what was not built (real ID/AML checks, email alerts, Buy It Now, real payments, partner programme).

Date: 29 December 2026. This note compares our demo site with the iamsold model and other UK auction houses, then lists what we can add. It uses three sources: the attached PDF "The iamsold Model — Business & Website Study" (28 Dec 2026), the live iamsold.co.uk and rival sites, and our own code.

Demo rule: we sell no real property and take no real money. Any trade-body name (TPO, Propertymark, RICS) or company number we show must be marked as a placeholder until the company really holds it. We do not show fake memberships, reviews or sale figures.

## 1. Where our site stands today

| Area | What we have |
| --- | --- |
| Home | Photo hero, featured live lot, search that feeds the catalogue, type tiles, six soonest lots, four-step guide, fee band, seller band |
| Live auctions | Keyword, type, bedrooms, max price, sort; filters in the URL; grid of cards |
| Lot page | Photo, key facts, description, sample Buyer Information Pack list, bid history, countdown, bid form, fee line, save lot, three rules |
| Bidding | One bid at a time, server rules, bid step, private reserve, 2-minute soft close, 15-second refresh |
| Results | Three closed lots and a computed stats strip |
| Account | Register, log in, my bids, won lots, watchlist in the browser, seller listings |
| Seller / Staff | Listing form with staff review, approve or reject, audit log |
| Help | One "How it works" page and one fee calculator |
| Gaps | No calendar, no separate buyer or seller hub, no FAQ or glossary, no contact or about page, no legal pages, no legal pack to read, no ID/AML step, no auto-bid, no alerts, no valuation form, no viewing booking, no stamp duty tool |

## 2. What the best sites do that we do not

From the PDF and the site research:

| Feature or page | Who has it | Why it matters |
| --- | --- | --- |
| Stage-by-stage Buyer (6) and Seller (7) hubs | iamsold | The PDF calls this iamsold's best asset: it says what is happening, what to do now and what comes next |
| Buyer Information Pack / legal pack to read before bidding, with a dated addendum | iamsold, Allsop, Clive Emson, Bond Wolfe, Pugh, Auction House | Proof that the lot is real; the addendum is the signature of an auction |
| Register to bid for one lot, with ID/AML upload and terms acceptance, plus an approval status in the account | iamsold, Allsop, Bond Wolfe, Savills | Turning up as a "verified bidder"; Savills shows Approved / ID required / Pending |
| Automatic (maximum) bidding and proxy or phone requests | iamsold, Auction House, BTG Eddisons, Bond Wolfe | Bidders who cannot watch the clock can still take part |
| Auction calendar with start and end dates, entry deadlines, add to calendar | Allsop, Bond Wolfe, SDL, Pugh | Makes the site an auction house with a diary, not one grid of lots |
| Full fee summary next to the bid button and a "total if you win" sum | iamsold "Calculate bid & fees"; others list fees on the lot | The Property Ombudsman names reservation fees as the top complaint driver; show the cost before the bid |
| Stamp duty (SDLT) or total-cost calculator | Almost none of the seven houses (only a third-party tool) | A real first-party calculator would visibly beat the big sites |
| Sold prices archive with guide price, sold price, lots offered, % sold, total raised | Savills, Allsop, McHugh, SDL, Pugh, Bond Wolfe | Sellers judge the guide by it; bosses read the totals as proof |
| Saved searches, property alerts, watchlist in the account | Rightmove, Zoopla, Auction House, Savills, BTG Eddisons | Keeps buyers coming back without an email team |
| Viewing booking / viewing schedule on the lot | Pugh, Bond Wolfe, Allsop, SDL | A buyer wants to see the house before bidding; the current list has no way to ask |
| Request a valuation / free appraisal for sellers | Auction House, Bond Wolfe, Pugh, iamsold (separate valuation site) | The main seller lead page; sellers judge the firm from it |
| Contact page (phone, email, address, reply time) and About/Meet the team with a named specialist on each lot | iamsold, Allsop, Auction House | Trust. Allsop puts a named person and direct line on the lot |
| Terms of sale, privacy, complaints, cookies, bidder code, fraud warning | iamsold, Allsop, Auction House | Basic legal must-haves; a real auction site is never without them |
| Auction formats: pre-auction (coming soon), live, unsold/still available, Buy It Now | iamsold (Pre-auction Marketing), BTG Eddisons, Bond Wolfe, Auction House | Covers the whole life of a lot, not only the live window |
| Partner agent proposition | iamsold (iamproperty) | The PDF says distribution through estate agents is the real moat |
| Insights / news / guides | iamsold, Pugh, SDL, Auction House, Allsop | Cheap credibility and search traffic |

What the PDF says to avoid: 1,000 location pages, five copies of the same explanation with drifting numbers, a login wall before the buyer sees value, a 2-minute session warning, "no fee" claims without the full cost, old fee documents still indexed, and decoration near price or countdown data.

## 3. Pages to add (lean sitemap)

The PDF proposes 12 templates instead of iamsold's 53 core pages. Our static site can reach that with a handful of new HTML pages and very little code:

| New page | Job | Size | Notes |
| --- | --- | --- | --- |
| `calendar.html` (Auction calendar) | List upcoming and live sale windows, dates, lot counts, add to calendar (.ics) | S/M | Feed from the API (`upcoming` and `live`); seed a few upcoming lots |
| `buying.html` (Buyer guide, 6 stages) | Find, register, read the pack, bid, pay, complete | S | Content page; replaces half of the long how-it-works page |
| `selling.html` (Seller guide, 7 stages) | Submit, pack, ID check, marketing, bidding, sale agreed, completion | S | Content page; links to the sell form |
| `faq.html` | Buyer and seller questions in plain words | S | Could share a page with the glossary |
| `glossary.html` | Reserve, starting bid, soft close, reservation fee, BIP, addendum, exchange, completion | S | Short definition list |
| `about.html` | Who we are, how we work, named auction team | S | Use honest demo copy; no fake reviews or memberships |
| `contact.html` | Phone, email, address, enquiry form, reply time, fraud warning | S/M | Needs a small contact endpoint or a labelled demo form |
| `terms.html`, `privacy.html`, `complaints.html`, `cookies.html` | Sale terms, privacy, complaints steps, cookies | S each | Labelled sample pages until the real company details exist; one "last updated" date each |
| `insights.html` (+ 2–3 articles) | Guides and market notes | S | Optional; good for the "full house" feel |
| `partners.html` | "For estate agents": the auction option for their sellers | S | Only if the partner model is the goal (see section 6) |
| `legal-pack.html` or a lot tab | Document centre: title, EPC, property forms, searches, addendum | M | Sample PDFs with dates; let visitors preview before login |

Footer and navigation should then be regrouped, as iamsold and Allsop do: Buy, Sell, Auctions (calendar, results), Help (guides, FAQ, glossary, fees), About/Contact, Legal.

## 4. Functions to add, in order

### Tier 1 — makes it feel like an auction house (small to medium)

1. **Fee summary and "total if you win" beside the bid button.** Show hammer price, example reservation fee, total, and a confirm step with the full sum before the bid is sent. We already show a fee line and a post-bid estimate; move the sum before the bid.
2. **Return to the lot after login.** A "Log in to bid" link should carry the lot URL and come back to the same bid panel (PDF fix 02).
3. **Lot page enrichment:** floorplan, map, council tax band, lease length / ground rent / service charge where relevant, EPC document link, named auctioneer or contact, auctioneer comments, important notice, addendum date. Start with extra seed fields and a tidy tab layout.
4. **Stamp duty and total-cost calculator.** Hammer + example fee + SDLT (first-time buyer, home mover, second home) in one tool on the lot page and fees page. No rival has a first-party calculator.
5. **Legal pack preview.** Sample documents in the buyer information pack with a date and "last updated", readable before an account wall (PDF fix 04).
6. **Sold results archive upgrades:** guide price vs sold price, filters by year and type, table view with lots offered, sold, % sold, total raised (Savills and Allsop style). We already have the stats; add the table and filters.

### Tier 2 — the account and bidding depth (medium)

7. **Register to bid for one lot:** accept auction terms, add ID/proof-of-address upload (demo, stored as a status only), show "Approved / ID required / Pending" in the account dashboard. Do not call it a real AML check; label it as a demo step.
8. **Automatic (maximum) bidding:** the system bids the next step up to the buyer's maximum. Needs a small schema and engine change, plus new tests for the bid rules.
9. **Watchlist and saved searches in the account.** Today the watchlist lives only in the browser. Move it to the account, add "email me when a lot like this is listed" as an in-app list first; real email needs a provider.
10. **Viewing booking and pre-bid enquiry:** a slot request form on the lot that the staff panel can see. No email needed if it is stored.
11. **Request a valuation / seller appraisal:** a short lead form for sellers (address, type, timescale), shown in the staff panel. This is the main seller entry page.
12. **Pre-auction (coming soon) lots and an unsold/still-available section.** The API already has UPCOMING and ENDED_UNSOLD; give them a proper page and a status filter in the catalogue.

### Tier 3 — later or only if the boss wants it (large)

13. Phone or proxy bidding requests for people who cannot bid online.
14. SMS one-time codes or two-step login.
15. Live-streamed auction view and multi-lot sale events.
16. AI summary of the legal pack (Bond Wolfe "Docuwise" style) with a clear accuracy warning.
17. Location pages for search traffic (the PDF says skip the 1,000-page tail).

## 5. Fixes to our current flow (from the PDF, cheap to do)

- Keep one fee and term source: 5% minimum £6,000, example only; 24-hour payment; 2-minute soft close. One page owns each fact; other pages link to it.
- Add "last updated" dates on fees, terms and guides.
- Put the fee and the "example only" label close to the price and the bid button (we do this now; keep it).
- Never force login before the buyer can read the lot, the pack or the fees (we do this now; keep it).
- Do not add a short session timer; use the long activity-based session we have.
- Make errors and empty states give the next step (the catalogue empty state does this now).
- Name the packs one way everywhere: "Buyer Information Pack" and "Auction Pack" are two different things; do not swap the words.

## 6. Business decisions the boss should settle (from the PDF)

1. **Which seller do we serve first?** Chain-free, probate, vacant, refurbishment or motivated movers. The copy and the seller page depend on it.
2. **Who pays the fee?** Buyer-paid (iamsold model), seller-paid, or hybrid. It changes the buyer pool, the fee wording and the calculator.
3. **How do we reach sellers?** Direct sellers (what the demo assumes now) or partner estate agents (the PDF's recommendation is a small pilot with a few branches). If partners are the plan, add `partners.html` and an agent enquiry form.
4. **Demo or real claims?** Until the company holds a redress membership or client-account scheme, the trust block must say "placeholder" or stay silent.

## 7. Suggested order of work

| Step | Work | Why first |
| --- | --- | --- |
| 1 | Auction calendar, buyer guide, seller guide, FAQ, glossary, about, contact, legal pages, footer regroup | Turns a 9-page demo into a full site with little code; fills the biggest first-impression gap |
| 2 | Fee summary + total before bid, return to lot after login, lot page extras (map/floorplan/council tax/lease), stamp duty + cost calculator, legal pack preview | Makes the lot page and bid flow match the big houses and adds something they lack |
| 3 | Results table view and filters, pre-auction and unsold sections, saved watchlist in the account | Completes the life of a lot and the buyer's return loop |
| 4 | Register-to-bid flow with ID/AML demo step and approval status, valuation lead form, viewing booking, auto-bid | Adds real account depth; needs schema and API work and tests |

## Sources checked

- Attached PDF: "The iamsold Model — Business & Website Study" (14 pages, 28 Dec 2026).
- iamsold: iamsold.co.uk — buying at auction, fees explained, registering to bid, Buyer Information Packs, selling at auction, auction packs, FAQ, Buyer/Seller Hub, glossary, MMoA terms PDF, Client Money Protection page.
- Others: sdlauctions.co.uk (past auctions, buyer fees), btgeddisonspropertyauctions.com (register to bid, example lot), auctionhouse.co.uk (guide, account, example online lot), allsop.co.uk/auctions (lot page, register to bid, past auction results), cliveemson.co.uk (buying guide, buyer fees, results), bondwolfe.com (remote bidding, legal packs, Docuwise), pugh-auctions.com (additional costs, previous results), auctions.savills.co.uk (past auctions, remote bidding), mchughandco.com (past results), hollismorgan.co.uk (buying by auction), propertysolvers.co.uk (fee + SDLT calculator).
- Portals: Rightmove and Zoopla help pages on saved searches and alerts.
- Regulatory context: The Property Ombudsman (2026 property auction complaints note), RICS practice alert on real-estate auction sales, Propertymark AML guide for auctioneers.
