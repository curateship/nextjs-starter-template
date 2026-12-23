-- Real estate, a property's page (task real-estate/01, Parts 25 to 31): each
-- price a property has had, the rate the payment estimate starts from, and
-- reports about a property.

-- Each price a property has had since it went up, with its day (Part 30).
CREATE TABLE IF NOT EXISTS "real_estate_price_changes" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "property_id" varchar(36) NOT NULL REFERENCES "real_estate_properties"("id") ON DELETE CASCADE,
  "price_cents" bigint NOT NULL,
  "changed_at" timestamp with time zone NOT NULL,
  CONSTRAINT "real_estate_price_changes_price_check" CHECK ("price_cents" > 0)
);
CREATE INDEX IF NOT EXISTS "ix_real_estate_price_changes_property"
  ON "real_estate_price_changes" ("property_id", "changed_at");

-- A property that is up already starts its history at the price it has, from
-- the day it went up, so its first change can be told from a drop.
INSERT INTO "real_estate_price_changes" ("id", "workspace_id", "property_id", "price_cents", "changed_at")
SELECT gen_random_uuid()::text, p."workspace_id", p."id", p."price_cents", coalesce(p."listed_at", p."created_at")
FROM "real_estate_properties" p
WHERE p."status" = 'active'
  AND p."price_cents" IS NOT NULL
  AND p."changes_property_id" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "real_estate_price_changes" c WHERE c."property_id" = p."id");

ALTER TABLE "real_estate_properties"
  -- The price before the last drop and when it dropped, which is what "Price
  -- reduced" and the crossed-out price read. Both empty when the last change
  -- was not a drop.
  ADD COLUMN IF NOT EXISTS "price_was_cents" bigint,
  ADD COLUMN IF NOT EXISTS "price_dropped_at" timestamp with time zone;

ALTER TABLE "real_estate_properties" DROP CONSTRAINT IF EXISTS "real_estate_price_drop_pair_check";
ALTER TABLE "real_estate_properties" ADD CONSTRAINT "real_estate_price_drop_pair_check"
  CHECK (("price_was_cents" IS NULL) = ("price_dropped_at" IS NULL));

-- The yearly rate the monthly payment estimate starts from, in hundredths of
-- a percent: 479 is 4.79%. Empty means the estimate is left off (Part 28).
ALTER TABLE "real_estate_settings" ADD COLUMN IF NOT EXISTS "mortgage_rate_bps" integer;
ALTER TABLE "real_estate_settings" DROP CONSTRAINT IF EXISTS "real_estate_settings_rate_check";
ALTER TABLE "real_estate_settings" ADD CONSTRAINT "real_estate_settings_rate_check"
  CHECK ("mortgage_rate_bps" IS NULL OR "mortgage_rate_bps" BETWEEN 1 AND 3000);

-- Report a problem on a property, with its own reasons (Part 31).
ALTER TABLE "directory_listing_reports" ADD COLUMN IF NOT EXISTS "property_id" varchar(36)
  REFERENCES "real_estate_properties"("id") ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS "ix_directory_listing_reports_property" ON "directory_listing_reports" ("property_id");
ALTER TABLE "directory_listing_reports" DROP CONSTRAINT IF EXISTS "directory_listing_reports_subject_check";
ALTER TABLE "directory_listing_reports" ADD CONSTRAINT "directory_listing_reports_subject_check"
  CHECK (num_nonnulls("listing_id", "event_id", "promotion_id", "job_id", "property_id") = 1);
ALTER TABLE "directory_listing_reports" DROP CONSTRAINT IF EXISTS "directory_listing_reports_reason_check";
ALTER TABLE "directory_listing_reports" ADD CONSTRAINT "directory_listing_reports_reason_check"
  CHECK (("listing_id" IS NOT NULL AND "reason" IN ('wrong_hours', 'wrong_contact', 'closed', 'other')) OR ("event_id" IS NOT NULL AND "reason" IN ('wrong_time', 'cancelled', 'wrong_place', 'other')) OR ("promotion_id" IS NOT NULL AND "reason" IN ('not_honoured', 'ended', 'wrong_details', 'other')) OR ("job_id" IS NOT NULL AND "reason" IN ('filled', 'wrong_details', 'fake', 'other')) OR ("property_id" IS NOT NULL AND "reason" IN ('gone', 'wrong_details', 'fake', 'unfair_wording', 'other')));
