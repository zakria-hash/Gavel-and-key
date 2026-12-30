-- Add the AGENCY partner role and the agency display name.
ALTER TYPE "Role" ADD VALUE 'AGENCY';
ALTER TABLE "users" ADD COLUMN "agency_name" TEXT;
