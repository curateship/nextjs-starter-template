-- A featured plan that charges every month until the owner cancels, beside
-- the one-off plans (task directory/35). Every saved plan, checkout and
-- placement stays one-off: the new columns default to false or null.

ALTER TABLE "directory_featured_plans"
  ADD COLUMN IF NOT EXISTS "renews_monthly" boolean NOT NULL DEFAULT false;

-- A monthly plan has no days: each paid month lasts as long as Stripe's
-- month does. Only a listing plan can renew; an event's spot ends with the
-- event.
ALTER TABLE "directory_featured_plans"
  DROP CONSTRAINT IF EXISTS "directory_featured_plans_duration_check";
ALTER TABLE "directory_featured_plans"
  ADD CONSTRAINT "directory_featured_plans_duration_check" CHECK (
    ("kind" = 'listing' AND "renews_monthly" AND "duration_days" IS NULL)
    OR ("kind" = 'listing' AND NOT "renews_monthly" AND "duration_days" BETWEEN 1 AND 3650)
    OR ("kind" = 'event' AND NOT "renews_monthly" AND "duration_days" IS NULL)
  );

-- Copied from the plan when the reservation is written, so an admin who
-- switches a plan mid-payment cannot turn a one-off sale into a subscription.
ALTER TABLE "directory_featured_checkouts"
  ADD COLUMN IF NOT EXISTS "renews_monthly" boolean NOT NULL DEFAULT false;

-- A monthly spot's Stripe subscription, the moment its last paid month runs
-- out, and where its renewal stands: 'on' while it renews, 'cancelled' once
-- the owner or an admin stopped it (it runs to paid_through), 'ended' once
-- Stripe will never charge for it again. All null on a one-off spot.
ALTER TABLE "directory_featured_entitlements"
  ADD COLUMN IF NOT EXISTS "stripe_subscription_id" varchar(255),
  ADD COLUMN IF NOT EXISTS "paid_through" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "renewal" varchar(20),
  ADD COLUMN IF NOT EXISTS "renewal_checked_at" timestamp with time zone;

CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_featured_entitlements_subscription"
  ON "directory_featured_entitlements" ("stripe_subscription_id")
  WHERE "stripe_subscription_id" IS NOT NULL;

-- The background check only ever reads spots still renewing.
CREATE INDEX IF NOT EXISTS "ix_directory_featured_entitlements_renewal"
  ON "directory_featured_entitlements" ("renewal", "paid_through")
  WHERE "renewal" IN ('on', 'cancelled');

ALTER TABLE "directory_featured_entitlements"
  DROP CONSTRAINT IF EXISTS "directory_featured_entitlements_renewal_check";
ALTER TABLE "directory_featured_entitlements"
  ADD CONSTRAINT "directory_featured_entitlements_renewal_check" CHECK (
    ("stripe_subscription_id" IS NULL AND "renewal" IS NULL AND "paid_through" IS NULL)
    OR (
      "stripe_subscription_id" IS NOT NULL
      AND "renewal" IN ('on', 'cancelled', 'ended')
      AND "paid_through" IS NOT NULL
      AND "listing_id" IS NOT NULL
    )
  );
