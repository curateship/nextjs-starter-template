-- Real estate: saving a property, email alerts for new ones, an email when a
-- saved one changes, and featured properties (task real-estate/01, Parts 39
-- to 43).
--
-- Comes after 0180_cms_real_estate_enquiries.sql, whose open houses this adds
-- a column to, and after 0168_cms_featured_deals.sql, whose checks this
-- replaces; on live they go in that order.

-- Part 39. A saved item holds a listing or a property, never both. The
-- property's foreign key lives here only: the real estate schema already
-- imports the directory's.
ALTER TABLE "directory_save_items" ALTER COLUMN "listing_id" DROP NOT NULL;
ALTER TABLE "directory_save_items"
  ADD COLUMN IF NOT EXISTS "property_id" varchar(36)
    REFERENCES "real_estate_properties"("id") ON DELETE CASCADE;
ALTER TABLE "directory_save_items" DROP CONSTRAINT IF EXISTS "directory_save_items_subject_check";
ALTER TABLE "directory_save_items"
  ADD CONSTRAINT "directory_save_items_subject_check"
    CHECK (num_nonnulls("listing_id", "property_id") = 1);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_save_items_collection_property"
  ON "directory_save_items" ("collection_id", "property_id");
CREATE INDEX IF NOT EXISTS "ix_directory_save_items_property"
  ON "directory_save_items" ("property_id") WHERE "property_id" IS NOT NULL;

-- Part 40. One alert is one tab of the Real estate page with the filters that
-- were in view. Deleting the kind or the neighbourhood it names deletes the
-- alert, so it never widens into mail nobody asked for.
CREATE TABLE IF NOT EXISTS "real_estate_alerts" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "deal" varchar(10) NOT NULL,
  "kind_id" varchar(36) REFERENCES "real_estate_kinds"("id") ON DELETE CASCADE,
  "neighbourhood_id" varchar(36) REFERENCES "categories"("id") ON DELETE CASCADE,
  "min_cents" bigint,
  "max_cents" bigint,
  "beds" integer,
  "created_at" timestamp with time zone NOT NULL,
  CONSTRAINT "real_estate_alerts_deal_check" CHECK ("deal" IN ('sale', 'rent')),
  CONSTRAINT "real_estate_alerts_price_check" CHECK (
    ("min_cents" IS NULL OR "min_cents" > 0)
    AND ("max_cents" IS NULL OR "max_cents" > 0)
    AND ("min_cents" IS NULL OR "max_cents" IS NULL OR "min_cents" <= "max_cents")
  ),
  CONSTRAINT "real_estate_alerts_beds_check" CHECK ("beds" IS NULL OR "beds" BETWEEN 0 AND 50)
);
-- The same tab and filters twice is one alert.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_real_estate_alerts_same" ON "real_estate_alerts" (
  "workspace_id",
  "user_id",
  "deal",
  coalesce("kind_id", ''),
  coalesce("neighbourhood_id", ''),
  coalesce("min_cents", 0),
  coalesce("max_cents", 0),
  coalesce("beds", -1)
);

-- Parts 40 and 41. One row for each account that gets real estate email from
-- a site: what it has been told up to, the day its last email went, and
-- since when it hears about its saved properties, which is empty while that
-- is switched off. The row's id is what the stop link in every email is
-- signed over.
CREATE TABLE IF NOT EXISTS "real_estate_mail_readers" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "saved_changes_since" timestamp with time zone,
  "told_through" timestamp with time zone NOT NULL,
  "last_mailed_day" date,
  "claimed_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_real_estate_mail_readers_person"
  ON "real_estate_mail_readers" ("workspace_id", "user_id");

-- Part 41. When an open house was added, so the people who saved the property
-- hear about it once. Empty on the ones added before this file.
ALTER TABLE "real_estate_open_houses"
  ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone;

-- Part 42. An admin's free switch on an active property.
ALTER TABLE "real_estate_properties"
  ADD COLUMN IF NOT EXISTS "featured" boolean NOT NULL DEFAULT false;

-- A plan sells spots on listings, events, deals or properties, never two of
-- them. A property plan has days, like a deal plan, and never renews.
ALTER TABLE "directory_featured_plans"
  DROP CONSTRAINT IF EXISTS "directory_featured_plans_kind_check";
ALTER TABLE "directory_featured_plans"
  ADD CONSTRAINT "directory_featured_plans_kind_check"
    CHECK ("kind" IN ('listing', 'event', 'deal', 'property'));

ALTER TABLE "directory_featured_plans"
  DROP CONSTRAINT IF EXISTS "directory_featured_plans_duration_check";
ALTER TABLE "directory_featured_plans"
  ADD CONSTRAINT "directory_featured_plans_duration_check" CHECK (
    ("kind" = 'listing' AND "renews_monthly" AND "duration_days" IS NULL)
    OR ("kind" = 'listing' AND NOT "renews_monthly" AND "duration_days" BETWEEN 1 AND 3650)
    OR ("kind" = 'event' AND NOT "renews_monthly" AND "duration_days" IS NULL)
    OR ("kind" = 'deal' AND NOT "renews_monthly" AND "duration_days" BETWEEN 1 AND 3650)
    OR ("kind" = 'property' AND NOT "renews_monthly" AND "duration_days" BETWEEN 1 AND 3650)
  );

-- Part 43. A property plan may name one category and its spots, as a listing
-- plan does. The server only ever lets it name a neighbourhood.
ALTER TABLE "directory_featured_plans"
  DROP CONSTRAINT IF EXISTS "directory_featured_plans_category_check";
ALTER TABLE "directory_featured_plans"
  ADD CONSTRAINT "directory_featured_plans_category_check"
    CHECK (
      ("category_id" IS NULL AND "category_spots" IS NULL)
      OR (
        "kind" IN ('listing', 'property')
        AND "category_id" IS NOT NULL
        AND "category_spots" IS NOT NULL
        AND "category_spots" BETWEEN 1 AND 100
      )
    );

-- An open checkout for a property. Deleting the property is refused while one
-- is open, the same as a deal, so a payment never lands on nothing.
ALTER TABLE "directory_featured_checkouts"
  ADD COLUMN IF NOT EXISTS "property_id" varchar(36)
    REFERENCES "real_estate_properties"("id") ON DELETE RESTRICT;

ALTER TABLE "directory_featured_checkouts"
  DROP CONSTRAINT IF EXISTS "directory_featured_checkouts_subject_check";
ALTER TABLE "directory_featured_checkouts"
  ADD CONSTRAINT "directory_featured_checkouts_subject_check"
    CHECK (num_nonnulls("listing_id", "event_id", "promotion_id", "property_id") = 1);

ALTER TABLE "directory_featured_checkouts"
  DROP CONSTRAINT IF EXISTS "directory_featured_checkouts_category_check";
ALTER TABLE "directory_featured_checkouts"
  ADD CONSTRAINT "directory_featured_checkouts_category_check"
    CHECK ("category_id" IS NULL OR "listing_id" IS NOT NULL OR "property_id" IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_featured_checkouts_property"
  ON "directory_featured_checkouts" ("workspace_id", "property_id");

-- A paid spot on a property. Deleting the property deletes it. It keeps the
-- end its days alone give in `paid_ends_at`, as a deal's does, so a property
-- kept up longer gets back the days that were paid for.
ALTER TABLE "directory_featured_entitlements"
  ADD COLUMN IF NOT EXISTS "property_id" varchar(36)
    REFERENCES "real_estate_properties"("id") ON DELETE CASCADE;

ALTER TABLE "directory_featured_entitlements"
  DROP CONSTRAINT IF EXISTS "directory_featured_entitlements_subject_check";
ALTER TABLE "directory_featured_entitlements"
  ADD CONSTRAINT "directory_featured_entitlements_subject_check"
    CHECK (num_nonnulls("listing_id", "event_id", "promotion_id", "property_id") = 1);

ALTER TABLE "directory_featured_entitlements"
  DROP CONSTRAINT IF EXISTS "directory_featured_entitlements_paid_ends_check";
ALTER TABLE "directory_featured_entitlements"
  ADD CONSTRAINT "directory_featured_entitlements_paid_ends_check"
    CHECK (("promotion_id" IS NULL AND "property_id" IS NULL) = ("paid_ends_at" IS NULL));

ALTER TABLE "directory_featured_entitlements"
  DROP CONSTRAINT IF EXISTS "directory_featured_entitlements_category_check";
ALTER TABLE "directory_featured_entitlements"
  ADD CONSTRAINT "directory_featured_entitlements_category_check"
    CHECK ("category_id" IS NULL OR "listing_id" IS NOT NULL OR "property_id" IS NOT NULL);

CREATE INDEX IF NOT EXISTS "ix_directory_featured_entitlements_property_active"
  ON "directory_featured_entitlements" ("property_id", "status", "ends_at");
