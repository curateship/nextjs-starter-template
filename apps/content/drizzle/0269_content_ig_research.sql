-- IG Research, the second tool of the Tools block (workspace/docs/ig-research.md;
-- Tyler, 30 Nov 2026: "I want to take out the research feature from project into
-- a tool ... This feature now focus on instagram only. Remove all other socials").
--
-- A research project is a viral_projects row of its own, kind 'research', filed
-- under one Content project or none (content_project_id). Each Content project
-- keeps its own row under its own id, kind 'home', which holds its Vault ideas,
-- its hooks and its topic, and never shows in IG Research's list.
ALTER TABLE "viral_projects" ADD COLUMN IF NOT EXISTS "kind" varchar(10) NOT NULL DEFAULT 'home';
ALTER TABLE "viral_projects" DROP CONSTRAINT IF EXISTS "ck_viral_projects_kind";
ALTER TABLE "viral_projects" ADD CONSTRAINT "ck_viral_projects_kind" CHECK ("kind" IN ('home', 'research'));
ALTER TABLE "viral_projects" ADD COLUMN IF NOT EXISTS "content_project_id" varchar(36)
  REFERENCES "promo_projects"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "ix_viral_projects_content_project" ON "viral_projects" ("content_project_id");

-- Research reads Instagram alone. Every project's socials become Instagram, and
-- what YouTube, X, Reddit and LinkedIn found is deleted: Content is not live
-- yet. Vault ideas saved from them stay, since the Vault keeps its own copy.
ALTER TABLE "viral_projects" ALTER COLUMN "socials" SET DEFAULT '["instagram"]'::jsonb;
UPDATE "viral_projects" SET "socials" = '["instagram"]'::jsonb, "paused_socials" = '[]'::jsonb;
DELETE FROM "viral_project_results";
DELETE FROM "viral_project_keywords";
DELETE FROM "viral_same_idea";
DELETE FROM "viral_notified_videos";
DELETE FROM "viral_view_history";
DELETE FROM "viral_channel_usual";
DELETE FROM "viral_video_comments";
DELETE FROM "viral_project_hidden_channels";

-- What one find is on Instagram: a reel or a carousel, the carousel's slides,
-- the caption, and the audio a reel uses.
ALTER TABLE "viral_project_results" ADD COLUMN IF NOT EXISTS "kind" varchar(10) NOT NULL DEFAULT 'reel';
ALTER TABLE "viral_project_results" DROP CONSTRAINT IF EXISTS "ck_viral_project_results_kind";
ALTER TABLE "viral_project_results" ADD CONSTRAINT "ck_viral_project_results_kind" CHECK ("kind" IN ('reel', 'carousel'));
ALTER TABLE "viral_project_results" ADD COLUMN IF NOT EXISTS "slides" jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE "viral_project_results" ADD COLUMN IF NOT EXISTS "caption" text NOT NULL DEFAULT '';
ALTER TABLE "viral_project_results" ADD COLUMN IF NOT EXISTS "sound_id" varchar(64);
ALTER TABLE "viral_project_results" ADD COLUMN IF NOT EXISTS "sound_name" text;
ALTER TABLE "viral_project_results" ADD COLUMN IF NOT EXISTS "sound_artist" text;
ALTER TABLE "viral_project_results" ADD COLUMN IF NOT EXISTS "sound_original" boolean NOT NULL DEFAULT false;
-- Instagram hides a reel's plays on some posts, so a find may have none.
ALTER TABLE "viral_project_results" ALTER COLUMN "views" DROP NOT NULL;

-- The reading accounts: a browser profile signed in to a throwaway Instagram
-- account that only ever reads, as X's search accounts are (Tyler: "Spare account
-- in a browser"). Each counts the posts it was shown today, in UTC.
CREATE TABLE IF NOT EXISTS "content_ig_readers" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "profile_id" varchar(36) NOT NULL REFERENCES "promo_profiles"("id") ON DELETE CASCADE,
  "handle" varchar(40) NOT NULL DEFAULT '',
  "views_on" date,
  "views" integer NOT NULL DEFAULT 0,
  "stopped_on" date,
  "stop_reason" text NOT NULL DEFAULT '',
  "last_used_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_content_ig_readers_profile" ON "content_ig_readers" ("profile_id");

-- The posts a reading account may see in a day (Tyler: "200 a day").
CREATE TABLE IF NOT EXISTS "content_ig_settings" (
  "user_id" varchar(36) PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "posts_per_day" integer NOT NULL DEFAULT 200,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

-- One person's sample research project, given once.
CREATE TABLE IF NOT EXISTS "content_ig_sample_made" (
  "user_id" varchar(36) PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "made_at" timestamptz NOT NULL DEFAULT now()
);
