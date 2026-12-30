-- City tracker: what is opening, open, closed and being built in a site's city
-- (task city-tracker/01; Tyler, 30 Dec 2026: "Add a new content type called
-- "City tracker" this content type list whats being open, whats closed and
-- whats under construction").
--
-- Comes after 0188_cms_people_around_the_site.sql, whose checks on saves this
-- replaces, and 0187_cms_people.sql, whose checks on fields, old addresses and
-- reports it replaces; on live they go in that order.

-- A kind, such as Condo: the shape of directory_people_roles, with an icon.
CREATE TABLE IF NOT EXISTS "city_tracker_kinds" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "name" varchar(60) NOT NULL,
  "plural_name" varchar(60) NOT NULL,
  "slug" varchar(160) NOT NULL,
  "icon" varchar(30) NOT NULL DEFAULT 'building',
  "color" varchar(20) NOT NULL DEFAULT 'slate',
  "intro" varchar(600) NOT NULL DEFAULT '',
  "card_style" varchar(20) NOT NULL DEFAULT 'photo',
  "display_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "city_tracker_kinds_card_style_check" CHECK ("card_style" IN ('photo', 'square', 'list'))
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_city_tracker_kinds_name" ON "city_tracker_kinds" ("workspace_id", lower("name"));
CREATE UNIQUE INDEX IF NOT EXISTS "ux_city_tracker_kinds_slug" ON "city_tracker_kinds" ("workspace_id", "slug");

-- A place. A date is its first day and how exact it is, so "Spring 2027" is
-- 2027-04-01 and 'season'. An open place's date is null when nobody knows it.
CREATE TABLE IF NOT EXISTS "city_tracker_places" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "slug" varchar(160) NOT NULL,
  "state" varchar(20) NOT NULL DEFAULT 'draft',
  "name" varchar(200) NOT NULL,
  "status" varchar(20),
  "stage" varchar(20),
  "cancelled" boolean NOT NULL DEFAULT false,
  "date_start" date,
  "date_exact" varchar(10),
  "last_day" date,
  "last_day_set_at" timestamp with time zone,
  "changed_at" timestamp with time zone,
  "kind_id" varchar(36) REFERENCES "city_tracker_kinds"("id") ON DELETE SET NULL,
  "address" varchar(300) NOT NULL DEFAULT '',
  "address_key" varchar(300) NOT NULL DEFAULT '',
  "summary" varchar(300) NOT NULL DEFAULT '',
  "body" jsonb NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  "photo" varchar(600) NOT NULL DEFAULT '',
  "photo_focus_x" smallint,
  "photo_focus_y" smallint,
  "photo_credit" varchar(120) NOT NULL DEFAULT '',
  "photo_credit_url" varchar(600) NOT NULL DEFAULT '',
  "gallery" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "website" varchar(2000) NOT NULL DEFAULT '',
  "news" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "custom_values" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "listing_id" varchar(36) REFERENCES "directory_listings"("id") ON DELETE SET NULL,
  "before_place_id" varchar(36) REFERENCES "city_tracker_places"("id") ON DELETE SET NULL,
  "before_listing_id" varchar(36) REFERENCES "directory_listings"("id") ON DELETE SET NULL,
  "before_name" varchar(200) NOT NULL DEFAULT '',
  "first_published_at" timestamp with time zone,
  "created_by_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "city_tracker_places_state_check" CHECK ("state" IN ('draft', 'published')),
  CONSTRAINT "city_tracker_places_status_check" CHECK ("status" IN ('soon', 'building', 'open', 'closed')),
  -- A stage only while under construction, and always then.
  CONSTRAINT "city_tracker_places_stage_check" CHECK (
    ("stage" IS NOT NULL) = ("status" IS NOT DISTINCT FROM 'building')
    AND ("stage" IS NULL OR "stage" IN ('planned', 'approved', 'building', 'finishing'))
  ),
  CONSTRAINT "city_tracker_places_cancelled_check" CHECK (NOT "cancelled" OR "status" IS NOT DISTINCT FROM 'closed'),
  -- A closed place always has its date.
  CONSTRAINT "city_tracker_places_date_check" CHECK (
    ("date_start" IS NULL) = ("date_exact" IS NULL)
    AND ("date_exact" IS NULL OR "date_exact" IN ('day', 'month', 'season', 'year'))
    AND ("status" IS DISTINCT FROM 'closed' OR "date_start" IS NOT NULL)
  ),
  CONSTRAINT "city_tracker_places_last_day_check" CHECK (
    ("last_day" IS NULL) = ("last_day_set_at" IS NULL)
    AND ("last_day" IS NULL OR "status" IS NOT DISTINCT FROM 'open')
  ),
  CONSTRAINT "city_tracker_places_published_check" CHECK (
    "name" <> '' AND ("state" = 'draft' OR ("status" IS NOT NULL AND "address" <> ''))
  ),
  -- One thing was here before, at most, and never the place itself.
  CONSTRAINT "city_tracker_places_before_check" CHECK (
    num_nonnulls("before_place_id", "before_listing_id", nullif("before_name", '')) <= 1
    AND "before_place_id" IS DISTINCT FROM "id"
  ),
  CONSTRAINT "city_tracker_places_focus_check" CHECK (
    ("photo_focus_x" IS NULL) = ("photo_focus_y" IS NULL)
    AND ("photo_focus_x" IS NULL OR ("photo_focus_x" BETWEEN 0 AND 100 AND "photo_focus_y" BETWEEN 0 AND 100))
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_city_tracker_places_slug" ON "city_tracker_places" ("workspace_id", "slug");
-- A listing is linked to one place at most.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_city_tracker_places_listing"
  ON "city_tracker_places" ("listing_id") WHERE "listing_id" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "ix_city_tracker_places_state" ON "city_tracker_places" ("workspace_id", "state", "status");
CREATE INDEX IF NOT EXISTS "ix_city_tracker_places_address" ON "city_tracker_places" ("workspace_id", "address_key");
CREATE INDEX IF NOT EXISTS "ix_city_tracker_places_last_day"
  ON "city_tracker_places" ("last_day") WHERE "last_day" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "ix_city_tracker_places_before_place"
  ON "city_tracker_places" ("before_place_id") WHERE "before_place_id" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "ix_city_tracker_places_before_listing"
  ON "city_tracker_places" ("before_listing_id") WHERE "before_listing_id" IS NOT NULL;

-- The timeline. A step has two dates: when it happened, which the month and
-- year pages read, and the opening expected after it.
CREATE TABLE IF NOT EXISTS "city_tracker_steps" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "place_id" varchar(36) NOT NULL REFERENCES "city_tracker_places"("id") ON DELETE CASCADE,
  "what" varchar(10) NOT NULL,
  "status" varchar(20) NOT NULL,
  "stage" varchar(20),
  "cancelled" boolean NOT NULL DEFAULT false,
  "happened_start" date NOT NULL,
  "happened_exact" varchar(10) NOT NULL,
  "expected_start" date,
  "expected_exact" varchar(10),
  "before" jsonb,
  "by_hand" boolean NOT NULL DEFAULT false,
  "was_public" boolean NOT NULL DEFAULT false,
  "saved_at" timestamp with time zone NOT NULL,
  CONSTRAINT "city_tracker_steps_what_check" CHECK ("what" IN ('status', 'stage', 'date')),
  CONSTRAINT "city_tracker_steps_status_check" CHECK ("status" IN ('soon', 'building', 'open', 'closed')),
  CONSTRAINT "city_tracker_steps_stage_check" CHECK (
    ("stage" IS NOT NULL) = ("status" = 'building')
    AND ("stage" IS NULL OR "stage" IN ('planned', 'approved', 'building', 'finishing'))
  ),
  CONSTRAINT "city_tracker_steps_cancelled_check" CHECK (NOT "cancelled" OR "status" = 'closed'),
  CONSTRAINT "city_tracker_steps_dates_check" CHECK (
    "happened_exact" IN ('day', 'month', 'season', 'year')
    AND ("expected_start" IS NULL) = ("expected_exact" IS NULL)
    AND ("expected_exact" IS NULL OR "expected_exact" IN ('day', 'month', 'season', 'year'))
  )
);
CREATE INDEX IF NOT EXISTS "ix_city_tracker_steps_place" ON "city_tracker_steps" ("place_id", "saved_at");
CREATE INDEX IF NOT EXISTS "ix_city_tracker_steps_happened" ON "city_tracker_steps" ("workspace_id", "happened_start");

-- The people behind a place, in the order an admin dragged them into.
CREATE TABLE IF NOT EXISTS "city_tracker_place_people" (
  "place_id" varchar(36) NOT NULL REFERENCES "city_tracker_places"("id") ON DELETE CASCADE,
  "person_id" varchar(36) NOT NULL REFERENCES "directory_people"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "position" integer NOT NULL DEFAULT 0,
  PRIMARY KEY ("place_id", "person_id")
);
CREATE INDEX IF NOT EXISTS "ix_city_tracker_place_people_person" ON "city_tracker_place_people" ("person_id");

-- The dashboard's left page, one per site: the shape of directory_people_pages.
CREATE TABLE IF NOT EXISTS "city_tracker_pages" (
  "workspace_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "body" text NOT NULL DEFAULT '',
  "cover_url" text,
  "cover_images" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "locked" boolean NOT NULL DEFAULT false,
  "widgets" jsonb,
  "sections" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "updated_at" timestamp with time zone NOT NULL
);

-- Settings, Directory, City tracker. A site with no row has the starting answers.
CREATE TABLE IF NOT EXISTS "city_tracker_settings" (
  "workspace_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "settings" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "updated_at" timestamp with time zone NOT NULL
);

-- Tips from visitors: the shape of directory_person_suggestions. No admin
-- sees one until the link in the email is clicked.
CREATE TABLE IF NOT EXISTS "city_tracker_tips" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "what" varchar(20) NOT NULL,
  "name" varchar(200) NOT NULL,
  "address" varchar(300) NOT NULL,
  "date_start" date,
  "date_exact" varchar(10),
  "link" varchar(2000) NOT NULL DEFAULT '',
  "words" varchar(1000) NOT NULL DEFAULT '',
  "photo" varchar(600) NOT NULL DEFAULT '',
  "contact_email" varchar(255) NOT NULL,
  "status" varchar(30) NOT NULL DEFAULT 'pending_verification',
  "verify_token_hash" varchar(128),
  "verify_expires_at" timestamp with time zone,
  "verified_at" timestamp with time zone,
  "reviewed_by_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "reviewed_at" timestamp with time zone,
  "review_note" varchar(500) NOT NULL DEFAULT '',
  "place_id" varchar(36) REFERENCES "city_tracker_places"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "city_tracker_tips_what_check" CHECK ("what" IN ('soon', 'building', 'open', 'closed')),
  CONSTRAINT "city_tracker_tips_status_check"
    CHECK ("status" IN ('pending_verification', 'pending_review', 'approved', 'rejected')),
  CONSTRAINT "city_tracker_tips_needed_check" CHECK ("name" <> '' AND "address" <> ''),
  CONSTRAINT "city_tracker_tips_date_check" CHECK (
    ("date_start" IS NULL) = ("date_exact" IS NULL)
    AND ("date_exact" IS NULL OR "date_exact" IN ('day', 'month', 'season', 'year'))
  )
);
CREATE INDEX IF NOT EXISTS "ix_city_tracker_tips_status" ON "city_tracker_tips" ("workspace_id", "status");
CREATE INDEX IF NOT EXISTS "ix_city_tracker_tips_token" ON "city_tracker_tips" ("verify_token_hash");
CREATE INDEX IF NOT EXISTS "ix_city_tracker_tips_place" ON "city_tracker_tips" ("place_id") WHERE "place_id" IS NOT NULL;

-- A place's own fields are a seventh list.
ALTER TABLE "directory_custom_sections" DROP CONSTRAINT IF EXISTS "directory_custom_sections_kind_check";
ALTER TABLE "directory_custom_sections" ADD CONSTRAINT "directory_custom_sections_kind_check"
  CHECK ("kind" IN ('listing', 'event', 'job', 'property', 'post', 'person', 'tracker'));

-- A renamed place or kind forwards.
ALTER TABLE "old_addresses" DROP CONSTRAINT IF EXISTS "old_addresses_kind_check";
ALTER TABLE "old_addresses" ADD CONSTRAINT "old_addresses_kind_check"
  CHECK ("kind" IN ('listing', 'event', 'post', 'promotion', 'job', 'property', 'category', 'festival', 'series', 'post-kind', 'person', 'person-role', 'tracker-place', 'tracker-kind'));

-- Report a problem on a place's page.
ALTER TABLE "directory_listing_reports" ADD COLUMN IF NOT EXISTS "tracker_place_id" varchar(36)
  REFERENCES "city_tracker_places"("id") ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS "ix_directory_listing_reports_tracker_place"
  ON "directory_listing_reports" ("tracker_place_id");
ALTER TABLE "directory_listing_reports" DROP CONSTRAINT IF EXISTS "directory_listing_reports_subject_check";
ALTER TABLE "directory_listing_reports" ADD CONSTRAINT "directory_listing_reports_subject_check"
  CHECK (num_nonnulls("listing_id", "event_id", "promotion_id", "job_id", "property_id", "person_id", "tracker_place_id") = 1);
ALTER TABLE "directory_listing_reports" DROP CONSTRAINT IF EXISTS "directory_listing_reports_reason_check";
ALTER TABLE "directory_listing_reports" ADD CONSTRAINT "directory_listing_reports_reason_check" CHECK (
  ("listing_id" IS NOT NULL AND "reason" IN ('wrong_hours', 'wrong_contact', 'closed', 'other'))
  OR ("event_id" IS NOT NULL AND "reason" IN ('wrong_time', 'cancelled', 'wrong_place', 'other'))
  OR ("promotion_id" IS NOT NULL AND "reason" IN ('not_honoured', 'ended', 'wrong_details', 'other'))
  OR ("job_id" IS NOT NULL AND "reason" IN ('filled', 'wrong_details', 'fake', 'other'))
  OR ("property_id" IS NOT NULL AND "reason" IN ('gone', 'wrong_details', 'fake', 'unfair_wording', 'other'))
  OR ("person_id" IS NOT NULL AND "reason" IN ('wrong_details', 'not_here', 'take_down', 'other'))
  OR ("tracker_place_id" IS NOT NULL AND "reason" IN ('wrong_details', 'has_opened', 'not_closed', 'other'))
);

-- A saved item holds a listing, a property, a person or a place, never two.
ALTER TABLE "directory_save_items"
  ADD COLUMN IF NOT EXISTS "tracker_place_id" varchar(36)
    REFERENCES "city_tracker_places"("id") ON DELETE CASCADE;
ALTER TABLE "directory_save_items" DROP CONSTRAINT IF EXISTS "directory_save_items_subject_check";
ALTER TABLE "directory_save_items"
  ADD CONSTRAINT "directory_save_items_subject_check"
    CHECK (num_nonnulls("listing_id", "property_id", "person_id", "tracker_place_id") = 1);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_save_items_collection_tracker_place"
  ON "directory_save_items" ("collection_id", "tracker_place_id");
CREATE INDEX IF NOT EXISTS "ix_directory_save_items_tracker_place"
  ON "directory_save_items" ("tracker_place_id") WHERE "tracker_place_id" IS NOT NULL;
