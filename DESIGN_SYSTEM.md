# Design System — "Saleroom"

> **V1 brand skin, third edition (main static site, 30 Dec 2026 — trust redesign):** the main static site now follows the Saleroom tokens below: green-950 `#0e2e23` (dark fields, header/footer), green-700 `#145a43` (links, primary actions), chalk `#fbfbf8` (page paper), white paper surfaces, green-50 `#eef4f0`, marigold `#f5b841` (auction accent, ink text only), brick `#a8321e` (closing clock, errors), lines `#d6dcd6` / `#7d8f86`, muted `#4c5f57`. Each colour has a job: racing green = stability and tradition; chalk = legal and sale documents; marigold = the auction clock and value; brick = urgency and error. Surfaces balance trust with flow (30 Dec 2026, after feedback that the first flat pass felt lifeless): 16px cards, panels and inputs; 20–22px hero sale slip, bid panel and dialogs; pill buttons and rounded status pills; soft green-tinted shadows and a gentle hover lift on cards and the hero slip; calm 0.2s motion, never bouncing or blinking. The lot plate is a bordered white plate with 8px corners; statuses are rounded pills with a small dot. Display serif Source Serif 4 (headlines, prices, countdowns) with Public Sans for UI text — the pair named in the typography section below. (Earlier builds used Bodoni Moda + Archivo, then Newsreader + Public Sans; changed on 30 Dec 2026 after a typeface-and-trust review. See "Why these two typefaces" below.) The main site keeps a photo-led hero with the featured live lot shown as a white paper sale slip, a search deck, a filter-sidebar catalogue, a sticky bid panel on lot pages and computed demo stats on Results. Tokens live in `site.css`. The green "Saleroom" text below describes the earlier Next.js build; `apps/web` is the alternate UI.


> Version 2.0 — 2026-12-28. Direction revised with the `frontend-design` skill and checked against `impeccable` and `web-design-guidelines`. Tokens below are the single source of truth. Implement them as CSS custom properties in `apps/web/src/styles/tokens.css`; never hardcode hex values in components.

## Direction

- **Audience:** members of the public in England browsing and bidding on property, and sellers listing a property. Some are first-time bidders on a phone; some are experienced buyers on desktop.
- **Visual direction — "Saleroom":** the clarity of a printed auction catalogue and the authority of a legal sale notice. A deep British racing green field, chalk-white paper, marigold for the auction clock and brick red for the close. Flat ruled surfaces instead of floating rounded cards. One editorial serif for headlines, prices and the clock; one civic sans for forms, tables and body text. The design should feel like a county auction house's sale particulars made for a phone, not a generic property portal.
- **The one bold move — the lot plate and saleroom clock.** Every approved listing gets a lot number, shown as a small bordered "Lot 12" plate on the card, the property page and the bid panel. The countdown is set in the display serif and turns to a full marigold field ("Closing — final 2 minutes") when the auction is close. Everything around it stays quiet, ruled and precise.
- **Why this direction (not a default):**
  - The obvious choice for a UK property site is a portal look: navy + bright teal, geometric sans, rounded cards with soft shadows (Rightmove navy `#000433` + teal `#00DEB6`; OnTheMarket navy `#003D7A` + coral `#EB5C5F` + Plus Jakarta Sans). That is a good look, but it is the default any property site would get. Our earlier petrol/mint version was a version of the same idea. We deliberately depart from it: green instead of navy, serif against the sector's sans, flat catalogue rules instead of card shadows.
  - Auction catalogues and legal sale notices use lot numbers, ruled headings, exact figures and plain statements of fees and tenure. That is subject-specific, useful information, not decoration: the lot plate tells a buyer which lot they are bidding on, and the ruled "sale particulars" block holds guide price, tenure, EPC and fee notice.
  - What the sector does well is kept: a photo-led card, a visible status, a countdown on every live lot, current bid and next minimum, "You are leading" in words as well as colour (Bidspotter / Auction House), fee notice next to the guide price (ASA/CAP advice; RICS 2025), and plain material information (iamsold).
  - The previous petrol/mint palette and its checks are retired; new pairs are verified below.
- **Supported screens:** all screens, mobile-first. Breakpoints: 320 px minimum, 480 px, 768 px, 1024 px, 1280 px and up. Layout must work at 320 px wide and at 400% browser zoom without loss of content.

### Typography — two families, clear roles

- **Display: Source Serif 4** (Google Fonts, SIL OFL; weights 500, 600; true italic for quotes/captions). Used for page titles, card titles, guide prices, big numbers and the countdown. Sets the catalogue/editorial tone that separates the site from portal templates. Optical sizing on; line-height 1.05–1.15 for headings.
- **UI and body: Public Sans** (Google Fonts, SIL OFL; weights 400, 500, 600, 700). A civic and legal-document feel; excellent at small sizes and in forms and tables. Used for everything else. `font-variant-numeric: tabular-nums` for bids, prices, tables and timers.
- Load both with `next/font/google`, `display: swap`, subsets `latin`. Fallbacks: Source Serif 4 → Georgia, "Times New Roman", serif; Public Sans → Arial, Helvetica, sans-serif.
- No third family, no monospace for data. Do not use all-caps for labels or headings.

### Why these two typefaces — evidence and meaning (30 Dec 2026)

Chosen for trust and reliability, not fashion. Web search was unavailable that day, so the evidence below is from published research and known institutional practice, not live pages. Confirm sources when search returns.

- **Easy reading breeds belief.** Reber & Schwarz (1999, *Consciousness and Cognition*) found that hard-to-read statements are judged less true. Oppenheimer (2006, *Applied Cognitive Psychology*) found that hard-to-read type lowers the judged competence of the writer. *Meaning for us:* body text, forms, fees and numbers must be plain and easy to read. A high-contrast fashion serif (Bodoni Moda) fails this test.
- **Typefaces carry personality.** Henderson, Giese & Cote (2004, *Journal of Marketing*) showed that typeface features shift brand impressions, including trust. Brumberger (2003, *Technical Communication*) showed readers give typefaces consistent personas. *Meaning for us:* pick faces whose persona is "established, plain, public-service", not "luxury magazine".
- **Serifs carry heritage and authority.** Serif type is the long-standing voice of law, newspapers, reference books and auction catalogues (Christie's, Sotheby's, Bonhams use serif-led identities). Sans-serif type is the voice of public services, banks and portals. *Meaning for us:* serif for the house voice (headlines, prices, lot titles); sans for facts, forms and controls where speed and clarity matter most.
- **Source Serif 4** (Adobe, Frank Grießhammer; SIL OFL) was made for long-form reading on screens, with sturdy low-contrast strokes, open shapes and a large x-height. It reads as a reference book or sale catalogue, not a glossy cover. It has optical sizing and clear, lining numerals for prices.
- **Public Sans** (US Web Design System / GSA, derived from Libre Franklin; SIL OFL) was built by a government digital team for public services: neutral, plain, "government-grade" clarity. Franklin-style letterforms are the historic face of official forms and notices. Clear number shapes and strong small-text readability make it right for fees, bids and tables.
- **Rejected:** Bodoni Moda (fragile hairlines, fashion persona), Archivo (neutral but generic), Inter (clean but "tech start-up"), Playfair Display (wedding/luxury persona), Merriweather (heavy for UI).
- **Design rules that follow:** lining tabular numerals for every price and timer; sentence-case labels (no decorative capitals); one accent colour for value (gold) and one for live urgency; generous line spacing; calm motion; the fee notice next to the price, never hidden.

### Typography scale — five steps

| Token | Size / line height | Family / weight | Use |
| --- | --- | --- | --- |
| `--text-xs` | 0.75rem / 1.05rem (12/16.8 px) | Public Sans 500–600 | Labels, captions, table meta |
| `--text-sm` | 0.875rem / 1.4rem (14/22.4 px) | Public Sans 400–600 | Help text, table cells, small print |
| `--text-md` | 1rem / 1.55rem (16/24.8 px) | Public Sans 400–600 | Body, inputs, buttons; never smaller than 16 px for inputs on mobile |
| `--text-lg` | 1.25rem / 1.5rem (20/24 px) | Source Serif 4 600 for titles; Public Sans 600 for UI | Card titles, section headings |
| `--text-xl` | clamp(2rem, 1.3rem + 3vw, 3.25rem) / 1.08 | Source Serif 4 600 | Page titles, hero, guide price, saleroom clock |

- Line length 55–75 characters for description text.
- No letter-spaced uppercase overlines. Small labels use sentence case at 12–14 px in Public Sans 600 with `--color-muted`.
- Do not italicise or colour a single word in a headline for emphasis. The headline is one voice; hierarchy comes from scale and position.

## Tokens

### Brand and accents

| Token | Value | Use |
| --- | --- | --- |
| `--color-green-950` | `#0E2E23` | Header, footer, dark fields, main ink on light |
| `--color-green-700` | `#145A43` | Links, primary buttons, active nav |
| `--color-green-100` | `#DDEBE2` | Soft green tint for info panels |
| `--color-green-50` | `#EEF4F0` | Section background, table headers |
| `--color-marigold-400` | `#F5B841` | The saleroom clock close state, "Ends soon" field, one accent band |
| `--color-marigold-100` | `#FBE7BC` | Soft marigold tint (pending review, notices) |
| `--color-brick-700` | `#A8321E` | Action red: confirm bid, pay fee, urgency text, errors' accent, reject |
| `--color-brick-100` | `#F9E1DB` | Soft brick tint (fee notice, errors) |

### Neutrals

| Token | Value | Use |
| --- | --- | --- |
| `--color-ink` | `#14201C` | Main text and headings |
| `--color-muted` | `#4C5F57` | Secondary text (6.81:1 on white, 6.57:1 on chalk) |
| `--color-line` | `#D6DCD6` | Decorative rules, dividers, table lines |
| `--color-line-strong` | `#7D8F86` | Input borders and UI boundaries (3.42:1 on white) |
| `--color-surface` | `#FFFFFF` | Cards, forms, panels |
| `--color-chalk` | `#FBFBF8` | Page background (not warm cream; a cool paper white) |
| `--color-focus` | `#1B5FAA` | Keyboard focus ring on light backgrounds (6.43:1 on white) |

### Status colours

| Token | Value | Use |
| --- | --- | --- |
| `--color-success` | `#145A43` text on `#DDEBE2` | Success text and banners; 6.63:1 (verified) |
| `--color-warning-bg` | `#FBE7BC` | Notice background with ink text; 13.77:1 (verified) |
| `--color-error` | `#A8321E` | Error text on white; 6.69:1 (verified) |
| `--color-error-bg` | `#F9E1DB` | Error banner background; ink text 13.42:1, error text 5.36:1 (verified) |
| `--color-info` | `#145A43` | Info text/border on light |

Verified pairs (computed with the WCAG relative-luminance formula; re-check any new pair):

| Foreground | Background | Ratio | AA normal text? |
| --- | --- | --- | --- |
| `#14201C` | `#FFFFFF` | 16.76:1 | Yes |
| `#14201C` | `#FBFBF8` | 16.16:1 | Yes |
| `#4C5F57` | `#FFFFFF` | 6.81:1 | Yes |
| `#4C5F57` | `#FBFBF8` | 6.57:1 | Yes |
| `#FFFFFF` | `#0E2E23` | 14.65:1 | Yes |
| `#FFFFFF` | `#145A43` | 8.16:1 | Yes |
| `#145A43` | `#FFFFFF` / `#FBFBF8` | 8.16:1 / 7.87:1 | Yes |
| `#145A43` | `#DDEBE2` | 6.63:1 | Yes |
| `#14201C` | `#F5B841` | 9.43:1 | Yes |
| `#14201C` | `#FBE7BC` | 13.77:1 | Yes |
| `#FFFFFF` | `#A8321E` | 6.69:1 | Yes |
| `#A8321E` | `#FFFFFF` | 6.69:1 | Yes |
| `#A8321E` | `#F9E1DB` | 5.36:1 | Yes |
| `#14201C` | `#F9E1DB` | 13.42:1 | Yes |
| `#FFFFFF` | `#F5B841` | 1.78:1 | **No — never put white text on marigold** |
| `#14201C` | `#0E2E23` | 1.14:1 | **No — ink on green-950 is invisible; use white** |
| `#7D8F86` | `#FFFFFF` | 3.42:1 | Non-text only (input border, rule) |
| `#D6DCD6` | `#FFFFFF` | 1.39:1 | Decorative rules only, never a control boundary |

UI boundaries, icons and focus rings need 3:1 against neighbours (WCAG 1.4.11). Text needs 4.5:1 (large text 3:1). Focus ring: 3 px `#1B5FAA` with 2 px offset on light; 3 px `#F5B841` with 2 px offset on dark green.

### Spacing — 4 px base grid

`--space-1` 4px · `--space-2` 8px · `--space-3` 12px · `--space-4` 16px · `--space-5` 24px · `--space-6` 32px · `--space-7` 48px · `--space-8` 64px.
Page gutters: 16 px mobile, 24 px tablet, 32 px desktop. Max content width 1200 px; detail text column 720 px. Section gaps: 32 px mobile, 48 px desktop.

### Radius, borders, shadows

| Token | Value | Notes |
| --- | --- | --- |
| `--radius-sm` | 3px | Badges, inputs, lot plates (near-square, catalogue feel) |
| `--radius-md` | 4px | Buttons, cards, panels |
| `--radius-lg` | 6px | Dialogs only |
| `--border` | 1px solid `#D6DCD6` | Decorative rules only |
| `--border-control` | 1px solid `#7D8F86` | Inputs, secondary outlines |
| `--border-strong` | 2px solid `#14201C` | Selected/active emphasis, focus-adjacent |
| `--shadow-dialog` | 0 12px 32px rgba(14,46,35,.18) | Dialogs/sheets only; cards do not use drop shadows |

### Motion

- Transitions 120–180 ms, ease-out, only for state feedback (hover, open, confirm). No fade-and-slide-up section entrances, no animated cards, no pulsing/looping animation. Respect `prefers-reduced-motion`: no transform-based motion; state changes are still described in text. The saleroom clock updates its text; it never flashes or pulses.

## Components

Built once in `apps/web/src/components/ui/` and reused. Main controls are 44×44 px on touch (WCAG 2.2 minimum is 24×24 px; never below 24 px for any target).

- **Button**
  - Variants: `primary` (green-700 `#145A43`, white text; hover green-950), `accent` (brick-700 `#A8321E`, white text — confirm bid, pay fee), `secondary` (white, 1px line-strong border, ink text; hover green-50), `ghost` (transparent, ink text, underline on hover), `danger` (white with brick border/text; confirm reject).
  - Sizes: `sm` 36 px (dense desktop rows only), `md` 44 px, `lg` 52 px (main CTA on mobile and hero).
  - States: hover (darken 8%), focus-visible (3 px `#1B5FAA` ring, 2 px offset), active, disabled (background `#B9C4BD`, text `#3F4F48` — verify 4.5:1 before use; otherwise use muted text on `#E7ECE8`), loading (spinner + label, disabled, `aria-busy="true"`).
  - Sentence case, verb-led labels ("Place bid", "Pay reservation fee", "Create listing"). No arrow characters in labels. Full-width on mobile for primary actions.
- **Input / Select / TextArea**
  - Visible `<label>` above the field; helper text below in muted, linked with `aria-describedby`; error text below in `#A8321E` with an icon and plain message, `aria-invalid="true"`.
  - Height 44 px (48 px mobile), 3 px radius, `--border-control` border, 2 px ink border on focus plus focus ring. Password fields allow paste and password managers; "Show password" toggle is a real button with `aria-pressed`.
  - Amount fields: `inputmode="decimal"`, `£` prefix, right aligned, tabular numerals; parse to pence only on submit; keep the typed value on error.
- **LotPlate**
  - Small white plate with 1 px `#14201C` border, 3 px radius, sentence-case "Lot 12" in Public Sans 700, 12–14 px, with the number in tabular numerals. Sits top-left over the card image (white plate, ink text, always readable over photos) and beside the price on the property page and bid panel. Lot numbers are assigned in order of approval (1, 2, 3 …) and never reused. This is decorative-plus-informative, with `aria-label="Lot 12"` where needed.
- **Card (Listing card)**
  - White surface, 1 px `--border`, 4 px radius, no shadow, no floating gap effect. Image 4:3 at the top (full-bleed inside the border), alt required, sample fallback image. Below: LotPlate inline with the status stamp row, title (Source Serif 4 600, single link covering the card title), address area in muted text, a ruled meta row (beds, type, tenure) separated by thin rules, guide price in Source Serif 4 with "Starting bid £X" underneath, the short fee line "plus buyer reservation fee (example)" next to the price, and the saleroom clock for live lots.
  - Grid: 1 column under 640 px, 2 columns 640–1023 px, 3 columns 1024 px+. Cards in a row align their price and clock to a common baseline (`display: flex; flex-direction: column;` with the footer pushed down).
- **StatusStamp**
  - Rectangle with 3 px radius and 1 px border (not a pill), 12 px Public Sans 600, sentence case, with a small square/dot mark and the word. Live: green-950 field, white text, "Live". Ends soon (under 2 hours): marigold field, ink text, "Ends soon". Upcoming: white field, line-strong border, ink text, "Upcoming". Sold: green-700 field, white text, "Sold". Unsold: green-50 field, muted text, "Unsold". Pending review: marigold-100 field, ink text, "In review". Rejected: brick-100 field, brick text, "Rejected". Draft: white, line border, muted text.
- **SaleroomClock (countdown)**
  - Source Serif 4 600, tabular numerals; `time` element with `dateTime`; server-time offset, never the browser clock. Shows "Ends in 2d 4h" normally; under 1 hour, adds minutes ("Ends in 42m 10s"); under 2 minutes it switches to the closing state: a marigold field with ink text "Closing soon — ends in 1m 48s" and the word "Closing" so the state is not colour alone. On extension: "Extended — now ends 14:32" shown once. `aria-live="polite"` milestone announcements only (1 hour, 10 minutes, 2 minutes, extended, ended) via a separate visually hidden status region; not every second.
- **BidPanel ("bidding slip")**
  - White panel, 1 px border, 4 px radius, ruled sections like a sale slip: LotPlate + title; Guide price and fee line; current bid (Source Serif 4) and bid count; Reserve met / Reserve not met stamp; SaleroomClock; fee summary ("Buyer reservation fee (example): 4.8% of winning bid including VAT, min £6,000 — Example only, not final"); minimum acceptable bid; amount input with −/+ step buttons (44 px); primary/accent "Place bid".
  - Sticky right column on desktop; sticky bottom bar under 768 px that opens a bottom-sheet `<dialog>` with the same content. The bar must not hide focused elements: add bottom padding equal to bar height and scroll focused elements into view.
  - Confirm dialog restates amount, example fee, total if won, and the three bid rules; Confirm is disabled while submitting with a loading state. Server errors appear at the top of the panel and in a summary linked to the field; focus moves to the error summary.
  - After success: green-100 status banner "You are the leading bidder" (`role="status"`).
- **FeeNotice**
  - Brick-100 field with brick-700 left border 3 px, ink text, heading "Fees and charges", one sentence: "A buyer reservation fee (example) of 4.8% of the winning bid including VAT, minimum £6,000, applies. Example only — not final." Placed directly below the guide price on the detail page and as the short line "plus buyer reservation fee (example)" on cards. Never hidden behind a tab or tooltip (ASA/CAP advice on non-optional fees next to the guide price).
- **SaleParticulars (detail block)**
  - A definition-list layout for property facts, like printed sale particulars: Tenure, EPC, Council tax band (if shown), Property type, Bedrooms, Postcode, Lot number. Labels in muted sentence case (no all-caps), values in ink, separated by 1 px rules; two columns on desktop, stacked on mobile. Material-information text states it is demo information.
- **Alert / Banner**
  - Info: green-50 with green left border, ink text. Success: `#DDEBE2`, ink text, check icon. Error: `#F9E1DB`, ink text, error icon and `role="alert"`. Warning: marigold-100, ink text. Every variant has an icon and text, never colour alone.
- **Modal / Bottom sheet**
  - Native `<dialog>`; focus trap, Escape closes, focus returns to trigger; backdrop `rgba(14,46,35,.55)`; title connected by `aria-labelledby`; centred 6 px-radius card on desktop, bottom sheet on mobile (max width 520 px); body scroll locked; 44 px close button.
- **Table (bid history, admin)**
  - Header row `#EEF4F0` with ink text, 1 px rules, tabular numerals right-aligned for money. On narrow screens each row becomes a stacked record with labels, or scrolls inside a labelled region with a visible hint. Caption or heading for every table.
- **Pagination**
  - Previous/Next with page numbers, `aria-current="page"`, 44 px targets; hidden with one page.
- **EmptyState**
  - Short title (Source Serif 4), one sentence of direction, one action button where an action exists. No illustrations, no generic "Nothing here" copy. Examples: "No properties match these filters" + "Clear filters"; "No bids yet" + "Be the first to bid — the minimum is £150,000"; "No payments yet".
- **Loading / Skeleton**
  - Flat grey-green blocks (`#E7ECE8`) matching the final layout, no shimmer under reduced motion; visually hidden "Loading…" status. Never an endless spinner without text.
- **Toast**
  - `role="status"` for success, `role="alert"` for errors; top-right desktop, top mobile; success auto-dismiss after 6 seconds only; errors stay until dismissed; 44 px close.
- **Header / Footer**
  - Header: green-950 field, white text; wordmark "Auction House Demo" in Source Serif 4 600 with a small lot-plate mark; links Listings, How bidding works, Sign in / Register or account menu; mobile menu button 44 px opens a full-width panel (focus trap, Escape closes). Skip link "Skip to main content" is the first focusable item on every page.
  - Footer: green-950 field, white text and links; Listings, Fees explained, Terms (marked placeholder), Privacy (marked placeholder); line "Demo only — no real sales or payments." No fake trust badges, memberships or reviews.

## Page-level rules

- **Home:** open with the saleroom, not a generic hero. A short serif statement ("Property, sold in the open."), the search field (keyword/location + button), then a live strip: the three live lots ending soonest as cards with their saleroom clocks. Then Upcoming, then a plain three-step "How bidding works" (a real sequence, so numerals in Source Serif 4 are allowed here), then the fee and demo notice. No made-up statistics, no fake testimonials.
- **Listings:** ruled filter column on desktop, "Filters" sheet on mobile; active filter chips with remove buttons; result count in sentence case ("12 properties"); sort select; catalogue grid. Empty state is an invitation to act, not an apology.
- **Property detail:** gallery, address, LotPlate, status stamp and saleroom clock; key facts as SaleParticulars; description; material information; bid history; bid panel; fee notice; auction rules in plain sentences.
- **Seller and buyer dashboards:** ruled table/list views, status words, next action button, honest empty states, clear buttons.
- **Admin:** queue table, approve/reject (reject dialog needs a reason), bids per auction, audit log table with filters.
- **Auth pages:** one centred card, 400 px max width, clear link between sign in and register, no social login.

## Rules

- Use shared tokens and components; never hardcode colours, spacing numbers, font sizes or radii in individual screens.
- Document responsive behaviour and loading, empty and error states for every new component.
- Accessibility target: **WCAG 2.2 AA**. Key criteria: 1.4.3 and 1.4.11 contrast, 2.1.1 keyboard, 2.4.7 focus visible, 2.4.11 focus not obscured, 2.5.8 target size (24 px min, we use 44 px for main controls), 2.5.7 dragging alternatives (if a slider or map is ever added), 3.2.6 consistent help, 3.3.1/3.3.2/3.3.3 errors, 3.3.7 redundant entry, 3.3.8 accessible authentication (paste allowed, no puzzle), 1.4.1 use of colour, 2.2.1/2.2.2 timing (auction end is essential to the activity; countdown visible and announced at milestones; session timeout warns and offers "Stay signed in"), 1.4.4/1.4.10 reflow (320 px, 400% zoom).
- Test with keyboard only, browser zoom 400%, and a screen reader (NVDA on Windows or VoiceOver on macOS). Playwright runs axe on every main page; automated checks never replace a keyboard check.
- **Avoid generic AI design tells** (from `frontend-design`): no tracked all-caps eyebrows, no single coloured or italic word in a headline, no numbered markers unless the content is a real sequence, no arrow characters in buttons, no middle-dot meta strings, no optional labels above content, no fade-and-slide-up entrances on every section, no identical shadowed rounded card for everything, no warm-cream + terracotta palette, no fake trust stats.
- **Design review sequence:** use `frontend-design` thinking when a new screen is designed (pick the subject-specific move, keep one bold element); use `impeccable` critique/polish during Phase 6 for hierarchy, type, spacing, states and copy; run `web-design-guidelines` on the UI files during Phase 6. Record findings and fixes.
- Exceptions: propose in the PRD or a note with the rule, reason, alternative and approver. Approved exceptions are listed here:
  - Marigold `#F5B841` is used only with ink text (9.43:1); white text on marigold is banned.
  - Cards use borders and rules, not drop shadows; only dialogs use a shadow.

## Sources consulted (Dec 2026)

- Rightmove brand guidelines (navy/teal) and live measurement; OnTheMarket brand guidelines (Navy/Coral/Sky, Plus Jakarta Sans) — used as the sector default we deliberately depart from.
- iamsold.co.uk — listing cards, status badges, countdown, detail tabs, fee and material information, trust signals.
- Auction House and Bidspotter support pages — bid increments, next acceptable bid, "You are in the lead", soft-close extension.
- ASA/CAP advice on auction guide prices and non-optional charges; RICS practice alert on real-estate auction sales (Apr 2025); DMCCA 2024 price transparency rules.
- WCAG 2.2 Recommendation and W3C "What's new in 2.2".
- Skills applied: `frontend-design` (Anthropic), `impeccable` (pbakaus), `web-design-guidelines` (Vercel), installed under `.agents/skills/`.
