-- Real estate: each site's properties for sale and for rent, their kinds, a
-- building's units, and the Real estate dashboard's left page (task
-- real-estate/01, Parts 1 to 8; Tyler, 22 Dec 2026: "I want a new content type
-- for real estates").

-- A kind of property, such as House or Condo. Each site keeps its own list,
-- the same shape as job_kinds.
CREATE TABLE IF NOT EXISTS "real_estate_kinds" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "name" varchar(60) NOT NULL,
  "color" varchar(20) NOT NULL DEFAULT 'slate',
  "display_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

-- "Condo" and "condo" are one kind.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_real_estate_kinds_workspace_name"
  ON "real_estate_kinds" ("workspace_id", lower("name"));

-- A property, and a poster's change to one: a change is a waiting row that
-- names the live property in changes_property_id, so the review queue is one
-- list and a property's columns are written once. Deleting a listing deletes
-- its properties, as it does its deals and jobs.
CREATE TABLE IF NOT EXISTS "real_estate_properties" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "deal" varchar(10) NOT NULL DEFAULT 'sale',
  "title" varchar(200) NOT NULL,
  "slug" varchar(160) NOT NULL DEFAULT '',
  "description" text NOT NULL DEFAULT '',
  "kind_id" varchar(36) REFERENCES "real_estate_kinds"("id") ON DELETE SET NULL,
  -- Cents. bigint, because a house past $21 million does not fit an integer.
  "price_cents" bigint,
  "beds" integer,
  "baths" numeric(4, 1),
  "size_sqft" integer,
  "address" varchar(300) NOT NULL DEFAULT '',
  "unit" varchar(40) NOT NULL DEFAULT '',
  "latitude" numeric(9, 6),
  "longitude" numeric(10, 6),
  "located_for" varchar(300),
  "listing_id" varchar(36) REFERENCES "directory_listings"("id") ON DELETE CASCADE,
  "lister_name" varchar(200) NOT NULL DEFAULT '',
  "enquiry_email" varchar(255) NOT NULL DEFAULT '',
  "featured_image" varchar(600) NOT NULL DEFAULT '',
  "gallery" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "floor_plans" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "video_url" varchar(600) NOT NULL DEFAULT '',
  "free_from" date,
  "lease_months" integer,
  "lease_monthly" boolean NOT NULL DEFAULT false,
  "furnished" boolean,
  "pets" boolean,
  "includes" text[] NOT NULL DEFAULT '{}',
  "status" varchar(20) NOT NULL DEFAULT 'draft',
  "end_reason" varchar(20),
  "show_as_ended" boolean NOT NULL DEFAULT false,
  "submitted_at" timestamp with time zone,
  "listed_at" timestamp with time zone,
  "ends_at" timestamp with time zone,
  "ended_at" timestamp with time zone,
  "reminded_for" timestamp with time zone,
  "created_by_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "reviewed_by_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "reviewed_at" timestamp with time zone,
  "review_note" varchar(500) NOT NULL DEFAULT '',
  "changes_property_id" varchar(36) REFERENCES "real_estate_properties"("id") ON DELETE CASCADE,
  "custom_values" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "real_estate_deal_check" CHECK ("deal" IN ('sale', 'rent')),
  CONSTRAINT "real_estate_status_check" CHECK ("status" IN ('draft', 'waiting', 'unpaid', 'active', 'ended', 'refused')),
  CONSTRAINT "real_estate_end_reason_check" CHECK (("status" = 'ended') = ("end_reason" IS NOT NULL) AND ("end_reason" IS NULL OR "end_reason" IN ('sold', 'rented', 'expired', 'poster', 'admin'))),
  CONSTRAINT "real_estate_shown_as_ended_check" CHECK (NOT "show_as_ended" OR coalesce("end_reason", '') IN ('sold', 'rented')),
  CONSTRAINT "real_estate_active_has_dates_check" CHECK ("status" <> 'active' OR ("listed_at" IS NOT NULL AND "ends_at" IS NOT NULL)),
  -- Tyler, 22 Dec 2026, on whether a price must show: "Yes, always".
  CONSTRAINT "real_estate_active_has_price_check" CHECK ("status" <> 'active' OR "price_cents" IS NOT NULL),
  CONSTRAINT "real_estate_change_status_check" CHECK ("changes_property_id" IS NULL OR "status" IN ('waiting', 'refused')),
  CONSTRAINT "real_estate_price_check" CHECK ("price_cents" IS NULL OR "price_cents" > 0),
  CONSTRAINT "real_estate_beds_check" CHECK ("beds" IS NULL OR "beds" BETWEEN 0 AND 50),
  CONSTRAINT "real_estate_baths_check" CHECK ("baths" IS NULL OR ("baths" BETWEEN 0 AND 50 AND "baths" * 2 = floor("baths" * 2))),
  CONSTRAINT "real_estate_size_check" CHECK ("size_sqft" IS NULL OR "size_sqft" > 0),
  CONSTRAINT "real_estate_lease_check" CHECK (("lease_months" IS NULL OR "lease_months" BETWEEN 1 AND 120) AND NOT ("lease_monthly" AND "lease_months" IS NOT NULL)),
  CONSTRAINT "real_estate_includes_check" CHECK ("includes" <@ ARRAY['heat', 'water', 'electricity', 'internet', 'parking']::text[]),
  CONSTRAINT "real_estate_sale_has_no_rental_answers_check" CHECK ("deal" = 'rent' OR ("free_from" IS NULL AND "lease_months" IS NULL AND NOT "lease_monthly" AND "furnished" IS NULL AND "pets" IS NULL AND "includes" = '{}')),
  CONSTRAINT "real_estate_position_pair_check" CHECK (("latitude" IS NULL) = ("longitude" IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS "ux_real_estate_workspace_slug"
  ON "real_estate_properties" ("workspace_id", "slug") WHERE "changes_property_id" IS NULL;
-- One change waits at a time, and one answer to it is kept.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_real_estate_change"
  ON "real_estate_properties" ("changes_property_id") WHERE "changes_property_id" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "ix_real_estate_workspace_status"
  ON "real_estate_properties" ("workspace_id", "status", "deal", "listed_at");
CREATE INDEX IF NOT EXISTS "ix_real_estate_listing" ON "real_estate_properties" ("listing_id");
CREATE INDEX IF NOT EXISTS "ix_real_estate_kind" ON "real_estate_properties" ("kind_id");
CREATE INDEX IF NOT EXISTS "ix_real_estate_ending" ON "real_estate_properties" ("ends_at") WHERE "status" = 'active';
CREATE INDEX IF NOT EXISTS "ix_real_estate_ended" ON "real_estate_properties" ("ended_at") WHERE "status" = 'ended';

-- A unit of a building for rent. A building is one property with units under
-- it, and its price is its cheapest free unit's rent.
CREATE TABLE IF NOT EXISTS "real_estate_units" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "property_id" varchar(36) NOT NULL REFERENCES "real_estate_properties"("id") ON DELETE CASCADE,
  "name" varchar(60) NOT NULL,
  "rent_cents" bigint NOT NULL,
  "beds" integer,
  "baths" numeric(4, 1),
  "size_sqft" integer,
  "free_from" date,
  "rented" boolean NOT NULL DEFAULT false,
  "display_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "real_estate_units_rent_check" CHECK ("rent_cents" > 0),
  CONSTRAINT "real_estate_units_beds_check" CHECK ("beds" IS NULL OR "beds" BETWEEN 0 AND 50),
  CONSTRAINT "real_estate_units_baths_check" CHECK ("baths" IS NULL OR ("baths" BETWEEN 0 AND 50 AND "baths" * 2 = floor("baths" * 2))),
  CONSTRAINT "real_estate_units_size_check" CHECK ("size_sqft" IS NULL OR "size_sqft" > 0)
);

CREATE INDEX IF NOT EXISTS "ix_real_estate_units_property"
  ON "real_estate_units" ("property_id", "display_order");

-- The Real estate dashboard's left page, one per site, the same shape as
-- directory_job_pages.
CREATE TABLE IF NOT EXISTS "directory_real_estate_pages" (
  "workspace_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "body" text NOT NULL DEFAULT '',
  "cover_url" text,
  "cover_images" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "locked" boolean NOT NULL DEFAULT false,
  "widgets" jsonb,
  "sections" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "updated_at" timestamp with time zone NOT NULL
);

-- A site's own fields can belong to properties (Part 3).
ALTER TABLE "directory_custom_sections" DROP CONSTRAINT IF EXISTS "directory_custom_sections_kind_check";
ALTER TABLE "directory_custom_sections" ADD CONSTRAINT "directory_custom_sections_kind_check"
  CHECK ("kind" IN ('listing', 'event', 'job', 'property'));

-- A renamed property forwards from its old address.
ALTER TABLE "old_addresses" DROP CONSTRAINT IF EXISTS "old_addresses_kind_check";
ALTER TABLE "old_addresses" ADD CONSTRAINT "old_addresses_kind_check"
  CHECK ("kind" IN ('listing', 'event', 'post', 'promotion', 'guide', 'job', 'property'));
