-- People: each site's people, their roles and the places they work, and the
-- People dashboard's left page (task people/01, Parts 1 to 9; Tyler, 29 Dec
-- 2026: "New content type called "People"").
--
-- "People" is also the CRM's word for contacts, so every table here starts
-- with directory_people or directory_person.

-- A role, such as Dentist or Chef. Each site keeps its own list, the shape of
-- job_kinds with an address and an introduction for the role's own page.
CREATE TABLE IF NOT EXISTS "directory_people_roles" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "name" varchar(60) NOT NULL,
  "plural_name" varchar(60) NOT NULL,
  "slug" varchar(160) NOT NULL,
  "color" varchar(20) NOT NULL DEFAULT 'slate',
  "intro" varchar(600) NOT NULL DEFAULT '',
  "card_style" varchar(20) NOT NULL DEFAULT 'square',
  "display_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "directory_people_roles_card_style_check" CHECK ("card_style" IN ('portrait', 'square', 'list'))
);

-- "Dentist" and "dentist" are one role.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_people_roles_name"
  ON "directory_people_roles" ("workspace_id", lower("name"));
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_people_roles_slug"
  ON "directory_people_roles" ("workspace_id", "slug");

-- 'published' is on the site and its lists. 'left' is off the lists with a
-- page that still opens and says why.
CREATE TABLE IF NOT EXISTS "directory_people" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "slug" varchar(160) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'draft',
  "left_reason" varchar(20),
  "left_at" timestamp with time zone,
  "first_name" varchar(100) NOT NULL DEFAULT '',
  "last_name" varchar(100) NOT NULL DEFAULT '',
  "name_before" varchar(30) NOT NULL DEFAULT '',
  "name_after" varchar(60) NOT NULL DEFAULT '',
  "other_names" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- The names and other names in lower case, written with every save, so one
  -- column answers every search. Never what comes before or after a name.
  "search_text" text NOT NULL DEFAULT '',
  "tagline" varchar(200) NOT NULL DEFAULT '',
  "body" jsonb NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  "photo" varchar(600) NOT NULL DEFAULT '',
  -- The spot every crop keeps in view, in percent. Null until somebody moves
  -- it, and then each crop picks its own start.
  "photo_focus_x" smallint,
  "photo_focus_y" smallint,
  "gallery" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "phone" varchar(60) NOT NULL DEFAULT '',
  "website" varchar(2000) NOT NULL DEFAULT '',
  "social_links" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- For invitations only. No public read may ever return it.
  "private_email" varchar(255) NOT NULL DEFAULT '',
  "main_button" varchar(20) NOT NULL DEFAULT 'none',
  "book_url" varchar(2000) NOT NULL DEFAULT '',
  "custom_values" jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Kept for good, so the New tag never comes back after a page is taken down
  -- and put up again.
  "first_published_at" timestamp with time zone,
  -- When "This is me, take it down" was granted. Publishing again asks first.
  "take_down_granted_at" timestamp with time zone,
  "created_by_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "directory_people_status_check" CHECK ("status" IN ('draft', 'published', 'left')),
  CONSTRAINT "directory_people_left_check" CHECK (
    ("status" = 'left') = ("left_reason" IS NOT NULL)
    AND ("left_reason" IS NULL OR "left_reason" IN ('retired', 'moved', 'passed', 'none'))
  ),
  CONSTRAINT "directory_people_name_check" CHECK ("first_name" <> '' OR "last_name" <> ''),
  CONSTRAINT "directory_people_button_check" CHECK ("main_button" IN ('none', 'book', 'call', 'website')),
  CONSTRAINT "directory_people_focus_check" CHECK (
    ("photo_focus_x" IS NULL) = ("photo_focus_y" IS NULL)
    AND ("photo_focus_x" IS NULL OR ("photo_focus_x" BETWEEN 0 AND 100 AND "photo_focus_y" BETWEEN 0 AND 100))
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_people_slug" ON "directory_people" ("workspace_id", "slug");
CREATE INDEX IF NOT EXISTS "ix_directory_people_status"
  ON "directory_people" ("workspace_id", "status", "first_published_at");

-- One to five roles, in order. The lowest position is the main one.
CREATE TABLE IF NOT EXISTS "directory_person_roles" (
  "person_id" varchar(36) NOT NULL REFERENCES "directory_people"("id") ON DELETE CASCADE,
  "role_id" varchar(36) NOT NULL REFERENCES "directory_people_roles"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "position" integer NOT NULL DEFAULT 0,
  PRIMARY KEY ("person_id", "role_id")
);
CREATE INDEX IF NOT EXISTS "ix_directory_person_roles_role" ON "directory_person_roles" ("role_id");

-- Where a person works: one of the site's listings, or a place typed by hand.
-- "position" orders a person's places. "listing_position" orders a listing's
-- people, and is null until somebody drags them.
CREATE TABLE IF NOT EXISTS "directory_person_places" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "person_id" varchar(36) NOT NULL REFERENCES "directory_people"("id") ON DELETE CASCADE,
  "listing_id" varchar(36) REFERENCES "directory_listings"("id") ON DELETE CASCADE,
  "place_name" varchar(200) NOT NULL DEFAULT '',
  "place_address" varchar(300) NOT NULL DEFAULT '',
  "latitude" numeric(9, 6),
  "longitude" numeric(10, 6),
  "located_for" varchar(300),
  "position" integer NOT NULL DEFAULT 0,
  "listing_position" integer,
  CONSTRAINT "directory_person_places_subject_check" CHECK (("listing_id" IS NULL) = ("place_name" <> '')),
  CONSTRAINT "directory_person_places_pin_check" CHECK (("latitude" IS NULL) = ("longitude" IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_person_places_listing"
  ON "directory_person_places" ("person_id", "listing_id");
CREATE INDEX IF NOT EXISTS "ix_directory_person_places_person" ON "directory_person_places" ("person_id", "position");
CREATE INDEX IF NOT EXISTS "ix_directory_person_places_listing" ON "directory_person_places" ("listing_id");

-- The dashboard's left page, one per site, the shape of directory_job_pages.
CREATE TABLE IF NOT EXISTS "directory_people_pages" (
  "workspace_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "body" text NOT NULL DEFAULT '',
  "cover_url" text,
  "cover_images" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "locked" boolean NOT NULL DEFAULT false,
  "widgets" jsonb,
  "sections" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "updated_at" timestamp with time zone NOT NULL
);

-- How a site shows its people, in Settings, Directory. A site with no row, or
-- a row that leaves something out, has the starting answers in
-- src/lib/directory-people/people-settings.ts.
CREATE TABLE IF NOT EXISTS "directory_people_settings" (
  "workspace_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "settings" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "updated_at" timestamp with time zone NOT NULL
);

-- A site's own fields can belong to people. Comes after
-- 0184_cms_posts_dashboard.sql, which last wrote this check.
ALTER TABLE "directory_custom_sections" DROP CONSTRAINT IF EXISTS "directory_custom_sections_kind_check";
ALTER TABLE "directory_custom_sections" ADD CONSTRAINT "directory_custom_sections_kind_check"
  CHECK ("kind" IN ('listing', 'event', 'job', 'property', 'post', 'person'));

-- A renamed person or role forwards. Comes after 0186_cms_guides_into_posts.sql,
-- which last wrote this check.
ALTER TABLE "old_addresses" DROP CONSTRAINT IF EXISTS "old_addresses_kind_check";
ALTER TABLE "old_addresses" ADD CONSTRAINT "old_addresses_kind_check"
  CHECK ("kind" IN ('listing', 'event', 'post', 'promotion', 'job', 'property', 'category', 'festival', 'series', 'post-kind', 'person', 'person-role'));

-- Report a problem on a person's page. Comes after
-- 0179_cms_real_estate_property_page.sql, which last wrote these checks.
ALTER TABLE "directory_listing_reports" ADD COLUMN IF NOT EXISTS "person_id" varchar(36)
  REFERENCES "directory_people"("id") ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS "ix_directory_listing_reports_person" ON "directory_listing_reports" ("person_id");
ALTER TABLE "directory_listing_reports" DROP CONSTRAINT IF EXISTS "directory_listing_reports_subject_check";
ALTER TABLE "directory_listing_reports" ADD CONSTRAINT "directory_listing_reports_subject_check"
  CHECK (num_nonnulls("listing_id", "event_id", "promotion_id", "job_id", "property_id", "person_id") = 1);
ALTER TABLE "directory_listing_reports" DROP CONSTRAINT IF EXISTS "directory_listing_reports_reason_check";
ALTER TABLE "directory_listing_reports" ADD CONSTRAINT "directory_listing_reports_reason_check" CHECK (
  ("listing_id" IS NOT NULL AND "reason" IN ('wrong_hours', 'wrong_contact', 'closed', 'other'))
  OR ("event_id" IS NOT NULL AND "reason" IN ('wrong_time', 'cancelled', 'wrong_place', 'other'))
  OR ("promotion_id" IS NOT NULL AND "reason" IN ('not_honoured', 'ended', 'wrong_details', 'other'))
  OR ("job_id" IS NOT NULL AND "reason" IN ('filled', 'wrong_details', 'fake', 'other'))
  OR ("property_id" IS NOT NULL AND "reason" IN ('gone', 'wrong_details', 'fake', 'unfair_wording', 'other'))
  OR ("person_id" IS NOT NULL AND "reason" IN ('wrong_details', 'not_here', 'take_down', 'other'))
);
