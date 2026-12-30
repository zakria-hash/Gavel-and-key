-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "EnquiryType" AS ENUM ('VIEWING', 'VALUATION', 'CONTACT');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('NEW', 'HANDLED');

-- AlterTable
ALTER TABLE "listings" ADD COLUMN "key_features" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "listings" ADD COLUMN "council_tax_band" TEXT;
ALTER TABLE "listings" ADD COLUMN "lease_years_remaining" INTEGER;
ALTER TABLE "listings" ADD COLUMN "ground_rent_pence" BIGINT;
ALTER TABLE "listings" ADD COLUMN "service_charge_pence" BIGINT;
ALTER TABLE "listings" ADD COLUMN "auctioneer_note" TEXT;
ALTER TABLE "listings" ADD COLUMN "important_notice" TEXT;
ALTER TABLE "listings" ADD COLUMN "addendum_at" TIMESTAMP(3);
ALTER TABLE "listings" ADD COLUMN "addendum_note" TEXT;
ALTER TABLE "listings" ADD COLUMN "pack_issued_at" TIMESTAMP(3);
ALTER TABLE "listings" ADD COLUMN "contact_name" TEXT;
ALTER TABLE "listings" ADD COLUMN "contact_role" TEXT;

-- CreateTable
CREATE TABLE "watchlist_items" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "listing_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "watchlist_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bidder_registrations" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "listing_id" TEXT NOT NULL,
    "status" "RegistrationStatus" NOT NULL DEFAULT 'APPROVED',
    "id_type" TEXT NOT NULL,
    "id_last4" TEXT NOT NULL,
    "terms_accepted_at" TIMESTAMP(3) NOT NULL,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bidder_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auto_bids" (
    "id" TEXT NOT NULL,
    "auction_id" TEXT NOT NULL,
    "bidder_id" TEXT NOT NULL,
    "max_amount_pence" BIGINT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auto_bids_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enquiries" (
    "id" TEXT NOT NULL,
    "type" "EnquiryType" NOT NULL,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'NEW',
    "listing_id" TEXT,
    "user_id" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "preferred_date" TIMESTAMP(3),
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "watchlist_items_user_id_created_at_idx" ON "watchlist_items"("user_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "watchlist_items_user_id_listing_id_key" ON "watchlist_items"("user_id", "listing_id");

-- CreateIndex
CREATE INDEX "bidder_registrations_listing_id_idx" ON "bidder_registrations"("listing_id");

-- CreateIndex
CREATE UNIQUE INDEX "bidder_registrations_user_id_listing_id_key" ON "bidder_registrations"("user_id", "listing_id");

-- CreateIndex
CREATE INDEX "auto_bids_auction_id_active_idx" ON "auto_bids"("auction_id", "active");

-- CreateIndex
CREATE UNIQUE INDEX "auto_bids_auction_id_bidder_id_key" ON "auto_bids"("auction_id", "bidder_id");

-- CreateIndex
CREATE INDEX "enquiries_status_created_at_idx" ON "enquiries"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "enquiries_type_idx" ON "enquiries"("type");

-- AddForeignKey
ALTER TABLE "watchlist_items" ADD CONSTRAINT "watchlist_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "watchlist_items" ADD CONSTRAINT "watchlist_items_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bidder_registrations" ADD CONSTRAINT "bidder_registrations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bidder_registrations" ADD CONSTRAINT "bidder_registrations_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_bids" ADD CONSTRAINT "auto_bids_auction_id_fkey" FOREIGN KEY ("auction_id") REFERENCES "auctions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_bids" ADD CONSTRAINT "auto_bids_bidder_id_fkey" FOREIGN KEY ("bidder_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
