-- Featured deals (promotions task 16).
--
-- An admin features a deal for free with a switch in the deal's window,
-- stored on the deal. A listing's owner can pay to feature a deal they sent,
-- through the same plans, checkouts and placements as a featured listing or
-- event, and the money goes to the site's own Stripe keys (Tyler, 6 Dec 2026).
--
-- A deal plan has days, like a listing plan (Tyler, 6 Dec 2026: "Deal plans
-- have days"): the spot ends after those days or when the deal ends,
-- whichever comes first. `paid_ends_at` keeps the end the days alone give, so
-- a deal whose end moves later, or that an admin starts again after End now,
-- gets back the days that were paid for.
--
-- Comes after 0167_cms_featured_monthly.sql, whose duration check this
-- replaces; on live the two go in that order.

ALTER TABLE "promotions"
  ADD COLUMN IF NOT EXISTS "featured" boolean NOT NULL DEFAULT false;

-- A plan sells spots on listings, events or deals, never two of them. A deal
-- plan has days, never renews and never names a category.
ALTER TABLE "directory_featured_plans"
  DROP CONSTRAINT IF EXISTS "directory_featured_plans_kind_check";
ALTER TABLE "directory_featured_plans"
  ADD CONSTRAINT "directory_featured_plans_kind_check"
    CHECK ("kind" IN ('listing', 'event', 'deal'));

ALTER TABLE "directory_featured_plans"
  DROP CONSTRAINT IF EXISTS "directory_featured_plans_duration_check";
ALTER TABLE "directory_featured_plans"
  ADD CONSTRAINT "directory_featured_plans_duration_check" CHECK (
    ("kind" = 'listing' AND "renews_monthly" AND "duration_days" IS NULL)
    OR ("kind" = 'listing' AND NOT "renews_monthly" AND "duration_days" BETWEEN 1 AND 3650)
    OR ("kind" = 'event' AND NOT "renews_monthly" AND "duration_days" IS NULL)
    OR ("kind" = 'deal' AND NOT "renews_monthly" AND "duration_days" BETWEEN 1 AND 3650)
  );

-- An open checkout for a deal. Deleting the deal is refused while one is
-- open, the same as a listing or an event, so a payment never lands on
-- nothing. The foreign key lives here only: the promotions schema already
-- imports the directory schema.
ALTER TABLE "directory_featured_checkouts"
  ADD COLUMN IF NOT EXISTS "promotion_id" varchar(36)
    REFERENCES "promotions"("id") ON DELETE RESTRICT;

ALTER TABLE "directory_featured_checkouts"
  DROP CONSTRAINT IF EXISTS "directory_featured_checkouts_subject_check";
ALTER TABLE "directory_featured_checkouts"
  ADD CONSTRAINT "directory_featured_checkouts_subject_check"
    CHECK (num_nonnulls("listing_id", "event_id", "promotion_id") = 1);

CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_featured_checkouts_promotion"
  ON "directory_featured_checkouts" ("workspace_id", "promotion_id");

-- A paid spot on a deal. Deleting the deal deletes it, the same as an
-- event's.
ALTER TABLE "directory_featured_entitlements"
  ADD COLUMN IF NOT EXISTS "promotion_id" varchar(36)
    REFERENCES "promotions"("id") ON DELETE CASCADE;

ALTER TABLE "directory_featured_entitlements"
  ADD COLUMN IF NOT EXISTS "paid_ends_at" timestamptz;

ALTER TABLE "directory_featured_entitlements"
  DROP CONSTRAINT IF EXISTS "directory_featured_entitlements_subject_check";
ALTER TABLE "directory_featured_entitlements"
  ADD CONSTRAINT "directory_featured_entitlements_subject_check"
    CHECK (num_nonnulls("listing_id", "event_id", "promotion_id") = 1);

ALTER TABLE "directory_featured_entitlements"
  DROP CONSTRAINT IF EXISTS "directory_featured_entitlements_paid_ends_check";
ALTER TABLE "directory_featured_entitlements"
  ADD CONSTRAINT "directory_featured_entitlements_paid_ends_check"
    CHECK (("promotion_id" IS NULL) = ("paid_ends_at" IS NULL));

CREATE INDEX IF NOT EXISTS "ix_directory_featured_entitlements_promotion_active"
  ON "directory_featured_entitlements" ("promotion_id", "status", "ends_at");
