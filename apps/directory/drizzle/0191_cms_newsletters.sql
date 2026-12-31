-- Newsletters (task newsletters/01): a draft filled from the site's own
-- content, reviewed by an admin and mailed by Broadcasts' sender.
--
-- A draft and a sent newsletter are rows in "broadcasts" and a template is a row
-- in "broadcast_templates", both marked app_area = 'newsletters' (0190). These
-- tables hold only what the shell has no column for. Everything here is new, so
-- the version live today runs the same with it or without it.

-- The Newsletters dashboard's left page, one per site: the shape of city_tracker_pages.
CREATE TABLE IF NOT EXISTS "newsletter_pages" (
  "workspace_id" varchar(36) PRIMARY KEY REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "body" text NOT NULL DEFAULT '',
  "cover_url" text,
  "cover_images" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "locked" boolean NOT NULL DEFAULT false,
  "widgets" jsonb,
  "sections" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "updated_at" timestamp with time zone NOT NULL
);

-- Settings, Newsletters. A site with no row has the starting answers.
-- started_at is when its starting template and flow were made, so a site that
-- deletes them never gets them again.
CREATE TABLE IF NOT EXISTS "newsletter_settings" (
  "workspace_id" varchar(36) PRIMARY KEY REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "settings" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "started_at" timestamp with time zone,
  "updated_at" timestamp with time zone NOT NULL
);

-- What a newsletter has beside its broadcast. The places in it, and why each
-- was picked, are in the broadcast's own blocks.
CREATE TABLE IF NOT EXISTS "newsletter_drafts" (
  "broadcast_id" varchar(36) PRIMARY KEY REFERENCES "broadcasts"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "template_id" varchar(36) REFERENCES "broadcast_templates"("id") ON DELETE SET NULL,
  -- The template's name when the draft was written, for one renamed or deleted since.
  "template_name" varchar(255) NOT NULL DEFAULT '',
  "covers_from" timestamp with time zone NOT NULL,
  "covers_to" timestamp with time zone NOT NULL,
  -- 'admin', 'automation' or 'copy'.
  "written_by" varchar(20) NOT NULL DEFAULT 'admin',
  "test_run" boolean NOT NULL DEFAULT false,
  -- The names of the blocks left out because nothing filled them.
  "left_out" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- Why it was written without the AI: 'no-key', 'cap', 'allowance' or 'failed'.
  "without_ai" varchar(20),
  "skipped_at" timestamp with time zone,
  "written_at" timestamp with time zone NOT NULL
);
CREATE INDEX IF NOT EXISTS "ix_newsletter_drafts_site" ON "newsletter_drafts" ("workspace_id", "written_at");

-- A draft being written, or one that failed and says why.
CREATE TABLE IF NOT EXISTS "newsletter_jobs" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "template_id" varchar(36) REFERENCES "broadcast_templates"("id") ON DELETE CASCADE,
  -- Whose AI allowance pays.
  "user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "written_by" varchar(20) NOT NULL DEFAULT 'admin',
  -- Both empty means since the last sent newsletter.
  "covers_from" date,
  "covers_to" date,
  "test_run" boolean NOT NULL DEFAULT false,
  -- An automation's run and step, so a step asked twice writes one draft.
  "run_key" varchar(120),
  "status" varchar(20) NOT NULL DEFAULT 'writing',
  "error" text,
  "broadcast_id" varchar(36) REFERENCES "broadcasts"("id") ON DELETE SET NULL,
  -- Whoever is writing it keeps this moving. One that stands still was lost.
  "lease_token" varchar(36),
  "lease_until" timestamp with time zone,
  "attempts" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "newsletter_jobs_status_check" CHECK ("status" IN ('writing', 'done', 'failed'))
);
-- One draft at a time for a site, however many ask.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_newsletter_jobs_writing"
  ON "newsletter_jobs" ("workspace_id") WHERE "status" = 'writing';
CREATE UNIQUE INDEX IF NOT EXISTS "ux_newsletter_jobs_run"
  ON "newsletter_jobs" ("run_key") WHERE "run_key" IS NOT NULL;

-- "Put in the next newsletter" and "Keep out of newsletters", one row a record.
CREATE TABLE IF NOT EXISTS "newsletter_picks" (
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  -- 'listings', 'events' and the rest: a key of the block that shows it.
  "kind" varchar(30) NOT NULL,
  "record_id" varchar(36) NOT NULL,
  "choice" varchar(10) NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  PRIMARY KEY ("workspace_id", "kind", "record_id"),
  CONSTRAINT "newsletter_picks_choice_check" CHECK ("choice" IN ('in', 'out'))
);

-- When a listing first went on the site. Until now only the day it was made was
-- kept, so one drafted weeks ago and published today looked weeks old. Listings
-- already up take the day they were made, the only day there is.
ALTER TABLE "directory_listings" ADD COLUMN IF NOT EXISTS "first_published_at" timestamp with time zone;
UPDATE "directory_listings" SET "first_published_at" = "created_at"
  WHERE "first_published_at" IS NULL AND "status" <> 'draft';
CREATE INDEX IF NOT EXISTS "ix_directory_listings_first_published"
  ON "directory_listings" ("workspace_id", "status", "first_published_at");
