-- Estimated monthly market rent for each listing (pence, optional; null for land).
ALTER TABLE "listings" ADD COLUMN "estimated_rent_pence" BIGINT;
