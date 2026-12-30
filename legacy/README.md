# Archive — first-version extras

The main Gavel & Key pages, `site.css`, `app.js` and `assets/` now live at the repo root and use the new API. This folder keeps the old Supabase SQL, fallback lot data, config file and self-check for reference only.

# Gavel and Key

Multi-page property auction web application (HTML, CSS, vanilla JavaScript, and Supabase SQL). Built via an AI-assisted workflow with human-led product rules, QA, bug triage, and iterative schema/UI verification.

## Overview & Build Workflow

Gavel and Key is a static multi-page storefront and auction flow backed by Supabase (`@supabase/supabase-js` v2 loaded via CDN). Rather than hand-coding every file from scratch, the build followed an AI-assisted direction model:

- **Specs & constraints:** Defined the multi-page user journeys, rules, and edge cases.
- **QA & bug triage:** Tested flows, caught regressions, and drove iterative fixes across scripts and SQL migrations.
- **Schema evolution:** Progressed database definitions through versioned scripts in `supabase/` (`schema.sql` -> `v2.sql` -> `v3.sql`, plus photo and dashboard updates).

## Repository Structure

- **Pages (HTML)**
  - `index.html`: Landing page and entry point.
  - `auctions.html`: Auction listings view.
  - `property.html`: Single-property detail view.
  - `results.html`: Auction results / outcomes view.
  - `sell.html`: Seller submission / listing flow.
  - `fees.html`: Fee schedule and terms.
  - `how-it-works.html`: Process explainer.
  - `account.html`: User registration, login, and account actions (including saved lots and bidding entry).
  - `admin.html`: Administrative interface.
- **Frontend Logic & Styling**
  - `app.js`: Primary client-side application logic (~63 KB).
  - `lots.js`: Lot data/handling helpers.
  - `check.js`: Validation/check utilities.
  - `supabase-config.js`: Client-side Supabase connection configuration.
  - `site.css`: Shared stylesheet.
- **Database (Supabase SQL)**
  - `supabase/schema.sql`: Base database schema.
  - `supabase/v2.sql`: Second schema/migration revision.
  - `supabase/v3.sql`: Third schema/migration revision.
  - `supabase/photos-update.sql`: SQL updates for property imagery/media records.
  - `supabase/dashboard.sql`: SQL definitions/queries supporting dashboard views.
- **Media Assets**
  - `assets/img/`: Property and room photography across `coastal`, `cottage`, `family`, `georgian`, `penthouse`, and `victorian` sets (exterior, living, kitchen, bedroom/terrace/garden variants)[cite: 1].

## How It Works

1. **Script loading:** HTML pages include `site.css` and load `@supabase/supabase-js@2`, `supabase-config.js`, `lots.js`, and `app.js` with `defer` (verify per-page script tags before deploying changes)[cite: 3].
2. **Database layer:** Run the SQL files in `supabase/` in the Supabase SQL Editor in order (`schema.sql` -> `v2.sql` -> `v3.sql`), then apply `photos-update.sql` and `dashboard.sql` as needed—review each script first so you do not re-run destructive statements on an existing project[cite: 1].
3. **Auth & data flow:** `supabase-config.js` initializes the client used by `app.js` and `account.html` for authentication, saved lots, bidding, and admin/seller operations[cite: 1, 3].

## Previewing / Hosting

Because this is a static multi-page site with browser scripts, host it over HTTP (such as GitHub Pages or any static web server) rather than opening files directly via `file://`, then open `index.html`.

## Security & Configuration Notes

- `supabase-config.js` is loaded in the browser, so it must only contain your **public** Supabase project URL and `anon` key—never a `service_role` key or private secrets.
- Enforce Row Level Security (RLS) and policies in Supabase for bids, accounts, seller listings, and admin actions rather than trusting client-side checks alone.

