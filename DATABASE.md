# Database

> PostgreSQL 16+, schema owned by Prisma migrations. All money in integer pence (`_pence`), all timestamps `timestamptz` (UTC). GBP only.

## Platform and ownership

- **Database:** PostgreSQL 16 or newer (Docker `postgres:16` locally; managed Postgres for preview, e.g. Neon/Supabase/Render — choose at preview step and record it here).
- **Environments:** Development (`auction_demo_dev`), Test (`auction_demo_test`, dedicated and reset per test run), Preview (`auction_demo_preview`). No production database exists for this demo.
- **Migration tool and location:** Prisma Migrate; schema at `apps/api/prisma/schema.prisma`, migrations at `apps/api/prisma/migrations`. Commands: `npx prisma migrate dev --name <name>` (local), `npx prisma migrate deploy` (preview). Never edit the preview database by hand.
- **Database role:** API connects as a non-superuser role that owns the schema and has only the rights it needs on this database. No other app connects to the database.

## Data model

| Table | Purpose | Key fields | Relationships | Owner / access |
| --- | --- | --- | --- | --- |
| `users` | Accounts (buyer, seller, admin) | `id` uuid PK, `email` citext UNIQUE, `password_hash`, `full_name`, `role` enum(BUYER, SELLER, ADMIN), `created_at`, `updated_at` | 1→many `listings` (seller), `bids` (bidder), `sessions` | User sees own row (name, email, role); admin sees all. Never return `password_hash`. Public never sees user rows. |
| `sessions` | Signed-in sessions | `id` uuid PK, `token_hash` text UNIQUE (SHA-256 of random token), `user_id` FK→users, `expires_at`, `created_at`, `revoked_at` nullable | many→1 `users` | API only. Client holds only the raw token in an HttpOnly cookie. Never exposed in any API response. |
| `listings` | Property listings | `id` uuid PK, `seller_id` FK→users, `title`, `description`, `address_line1`, `address_line2`, `town`, `postcode`, `property_type` enum, `bedrooms` int, `tenure` enum, `epc_rating` char nullable, `guide_price_pence` bigint, `estimated_rent_pence` bigint nullable, `starting_bid_pence` bigint, `reserve_price_pence` bigint, `bid_step_pence` bigint, `auction_start_at`, `auction_end_at`, `status` enum(DRAFT, PENDING_REVIEW, REJECTED, PUBLISHED, WITHDRAWN), `rejection_reason` text nullable, `submitted_at`, `approved_at`, `created_at`, `updated_at` | 1→many `listing_images`, 1→1 `auctions` | Public: only status PUBLISHED and its approved fields (never `reserve_price_pence`). Seller: own rows (including reserve). Admin: all rows. |
| `listing_images` | Image URLs per listing (max 10) | `id` uuid PK, `listing_id` FK→listings ON DELETE CASCADE, `url` text (https only), `alt_text`, `sort_order` int | many→1 `listings` | Same access as parent listing. Public sees images of PUBLISHED listings only. |
| `auctions` | Auction state for each approved listing | `id` uuid PK, `listing_id` FK→listings UNIQUE, `status` enum(SCHEDULED, LIVE, ENDED_SOLD, ENDED_UNSOLD), `start_at`, `end_at`, `original_end_at`, `extension_count` int default 0, `starting_bid_pence`, `bid_step_pence`, `reserve_price_pence` (copied at creation), `reserve_met` boolean default false, `current_bid_pence` bigint nullable, `current_winner_id` FK→users nullable, `ended_at` nullable, `created_at`, `updated_at` | 1→1 `listings`, 1→many `bids`, 1→many `payments` | Read access: public for PUBLISHED listings without reserve; admin all; seller own listing's auction. Only service layer writes. |
| `bids` | Every bid placed | `id` uuid PK, `auction_id` FK→auctions, `bidder_id` FK→users, `amount_pence` bigint, `status` enum(LEADING, OUTBID), `created_at` | many→1 `auctions`, many→1 `users` | Public: amount, status, time, masked bidder name ("Sam R.") only. Bidder: own rows with full details. Admin: all. No update except status LEADING→OUTBID by system; no client update/delete. |
| `payments` | Reservation fee per won auction | `id` uuid PK, `auction_id` FK→auctions, `buyer_id` FK→users, `amount_pence` bigint, `currency` char(3) default 'GBP', `status` enum(PENDING, PAID, EXPIRED), `stripe_checkout_session_id` text UNIQUE nullable, `stripe_payment_intent_id` text nullable, `checkout_expires_at` (auction end + 24 h), `paid_at` nullable, `created_at`, `updated_at` | many→1 `auctions`, many→1 `users` | Only the winning buyer (own payment) and admin can read. Only the API writes; status changes come from Stripe webhook or expiry job. Stripe ids never sent to other users. |
| `audit_log` | Key actions record | `id` bigserial PK, `actor_id` uuid FK→users nullable (null = system), `action` text, `entity_type` text, `entity_id` uuid/text, `details` jsonb (no secrets, no full emails), `created_at` | many→1 `users` (optional) | Admin read only; append only via service. No UPDATE/DELETE API. |
| `_prisma_migrations` | Prisma migration history | managed by Prisma | — | Never edited manually. |

Enums (in Prisma): `Role` (BUYER, SELLER, ADMIN); `ListingStatus` (DRAFT, PENDING_REVIEW, REJECTED, PUBLISHED, WITHDRAWN); `AuctionStatus` (SCHEDULED, LIVE, ENDED_SOLD, ENDED_UNSOLD); `BidStatus` (LEADING, OUTBID); `PaymentStatus` (PENDING, PAID, EXPIRED); `PropertyType` (HOUSE, FLAT, BUNGALOW, LAND, COMMERCIAL, OTHER); `Tenure` (FREEHOLD, LEASEHOLD, NOT_APPLICABLE).

## Relationships and constraints

- `users.email`: unique, stored lowercased; validated format. Use the `citext` extension or a `lower(email)` unique index; Prisma: store lowercased in service and add `@unique`.
- `users.role`: defaults to BUYER at the API layer; only seed creates ADMIN. Registration accepts BUYER or SELLER only.
- `sessions.user_id`: FK, ON DELETE CASCADE. A revoked or expired session is rejected; `token_hash` unique; index on `user_id`.
- `listings.seller_id`: FK→users, ON DELETE RESTRICT. A user with listings is not deleted in the demo (no delete-account feature).
- `auctions.listing_id`: UNIQUE (one auction per listing), FK ON DELETE RESTRICT.
- `auctions` CHECK constraints: `starting_bid_pence > 0`, `reserve_price_pence >= starting_bid_pence`, `bid_step_pence BETWEEN 100 AND 1000000`, `guide_price_pence > 0`, `end_at > start_at`, `current_bid_pence IS NULL OR current_bid_pence >= starting_bid_pence`.
- `auctions.reserve_met` and `current_bid_pence` and `current_winner_id` are derived by the service inside the bid/end transaction; they must always match the highest LEADING bid (if any). A reconciliation check in tests verifies this invariant.
- `bids`: FK `auction_id` ON DELETE CASCADE (auctions are never deleted in app code), `bidder_id` ON DELETE RESTRICT. CHECK `amount_pence > 0`. Index `(auction_id, created_at DESC)` and `(bidder_id, created_at DESC)`. At most one LEADING bid per auction: partial unique index `CREATE UNIQUE INDEX bids_one_leading_per_auction ON bids (auction_id) WHERE status = 'LEADING';` (add via raw SQL in a migration). This makes a two-leader state impossible even if service code has a bug.
- `payments`: UNIQUE `(auction_id)` (one payment record per auction winner), UNIQUE `stripe_checkout_session_id`. CHECK `amount_pence > 0`. Index `(buyer_id)`, `(status, checkout_expires_at)` for the expiry job.
- `listing_images`: `sort_order` unique per listing (`UNIQUE (listing_id, sort_order)`); max 10 enforced in service and validated in tests. URL must be `https://` and must not end in `.svg`; validate with Zod.
- `audit_log`: index `(created_at DESC)`, `(entity_type, entity_id)`, `(action)`. Append-only: the DB role has no need to delete; no API route edits rows.
- Indexes for common queries (verify with `EXPLAIN` on realistic seed data): `listings(status, auction_start_at)` and `listings(status, auction_end_at)`; GIN/trigram index on title/town/postcode is optional for the demo — a simple `ILIKE` is acceptable at demo data size, add `pg_trgm` only if search is slow; `auctions(status, start_at)` and `auctions(status, end_at)` for scheduler and filters; bids index above.

## Access controls

- **Primary control is in the API** (`SessionGuard`, role checks, ownership checks in services). The database is not exposed to clients. The API uses one non-superuser role.
- **RLS is not enabled in the demo** (documented exception in ARCHITECTURE.md). No direct client access exists, so RLS would be bypassed by the single app role and add complexity without a second actor. Before any direct database/API exposure (for example a BaaS client SDK), enable RLS with policies for every table.
- **Ownership rules to enforce in the API (and test):**
  - `users`: a user reads only their own profile; admin reads all; public gets none. Registration never creates ADMIN.
  - `sessions`: server-only. A user can revoke own session (sign out) only; never read another's.
  - `listings`: seller can read/update own listings only while status is DRAFT or REJECTED. Seller cannot edit while PENDING_REVIEW or PUBLISHED (rejecting returns 409). Buyer can read PUBLISHED listings only. Admin reads all and approves/rejects. Public reads PUBLISHED only. Reserve price is never in public/buyer responses.
  - `listing_images`: same as parent listing; child ownership is checked through `listing.seller_id`.
  - `auctions`: public read for PUBLISHED listings (no reserve); seller read own; admin read all; writes only by system services.
  - `bids`: buyer can create a bid only as themselves (`bidder_id` from session, never from request body) and only on LIVE auctions, not on own seller listing; admin cannot bid; user reads own bids; public reads bid amounts/time/masked names for PUBLISHED listings; no update/delete endpoints.
  - `payments`: winner reads own payment only; checkout creation checks auction winner id equals session user id; admin reads all; other users get 404 for unknown/foreign payment ids (hide existence).
  - `audit_log`: admin read only; writes only through `AuditService` inside the same transaction as the audited action.
- **If RLS is enabled later**, these policies map directly to the ownership rules above, using `auth.uid()` or a session setting `app.current_user_id`; test each operation for authorised and unauthorised users. Privileged roles bypass RLS; restrict them and test the real access path.
- **Test matrix:** for each table, test READ, INSERT, UPDATE and DELETE as: visitor (no session), other buyer, owning seller, other seller, admin, system job. Deny by default; any unexpected success is a failing test.

## Changes and recovery

- Schema changes only through Prisma migrations reviewed in a pull request/diff and applied with `prisma migrate deploy`. Never run manual DDL against preview data. No destructive migration without a backup of preview data.
- **Backup / restore:** local dev uses seed data and can be reset (`prisma migrate reset`). Before preview launch, check what backups the managed Postgres plan includes and perform one test restore into a separate database; record the provider, plan, and restore steps in the report. Owner: builder.
- **Sensitive data and retention:** email, full name, password hash (Argon2id), session token hashes, listings/addresses, bids, payment references. No card data is stored (Stripe Checkout). Demo is sample data only; no real customer data. Retention for demo: kept for the life of the preview; delete the preview database (or wipe rows) when the boss review ends, and never migrate demo data into a real system. Rejected/withdrawn listings and audit rows are retained in the demo for review; production retention policy is out of scope and flagged in the report.
- **Seed data:** `apps/api/prisma/seed.ts` creates: 1 admin (from `ADMIN_EMAIL`/`ADMIN_PASSWORD` env, never hardcoded), 2 sellers, 3 buyers, 6–8 sample listings using `https://placehold.co` style sample images (check licence) across Upcoming, Live with bids, and Ended states, at least one reserve-not-met and one sold. Seeding is idempotent and refuses to run when `NODE_ENV=production`.
