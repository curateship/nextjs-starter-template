-- Real estate, finding a property (task real-estate/01, Parts 15 to 24): the
-- neighbourhood a property is in, and the tick that hides its exact address.

ALTER TABLE "real_estate_properties"
  -- One of the site's neighbourhoods: a child of the category the site named
  -- for them in Settings. Filled in from the address when Google names one.
  ADD COLUMN IF NOT EXISTS "neighbourhood_id" varchar(36) REFERENCES "categories"("id") ON DELETE SET NULL,
  -- "Hide the exact address": visitors read the street with no number.
  ADD COLUMN IF NOT EXISTS "hide_address" boolean NOT NULL DEFAULT false,
  -- The spot a hidden property's marker is drawn at, near the door and never
  -- on it. Saved once, so loading the page again never narrows it down.
  ADD COLUMN IF NOT EXISTS "shown_latitude" numeric(9, 6),
  ADD COLUMN IF NOT EXISTS "shown_longitude" numeric(10, 6);

ALTER TABLE "real_estate_properties" DROP CONSTRAINT IF EXISTS "real_estate_shown_pair_check";
ALTER TABLE "real_estate_properties" ADD CONSTRAINT "real_estate_shown_pair_check"
  CHECK (("shown_latitude" IS NULL) = ("shown_longitude" IS NULL));

CREATE INDEX IF NOT EXISTS "ix_real_estate_neighbourhood" ON "real_estate_properties" ("neighbourhood_id");
