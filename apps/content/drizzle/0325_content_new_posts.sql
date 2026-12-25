-- IG Account Tracker and TikTok Account Tracker get the newest posts of every
-- account in a project at once, and by themselves at a time of day, as YT
-- Channel Tracker does (workspace/docs/ig-account-tracker.md, "New posts";
-- task workspace/tasks/Features/18-claude-key-walk-colour-and-five-more.md,
-- Part 5).

-- When the account's new posts were asked for along with the rest of its
-- project's. Empty once its read is queued.
ALTER TABLE "content_ig_tallies" ADD COLUMN IF NOT EXISTS "new_posts_wanted_at" timestamp with time zone;
CREATE INDEX IF NOT EXISTS "content_ig_tallies_new_posts_wanted_idx" ON "content_ig_tallies" ("new_posts_wanted_at") WHERE "new_posts_wanted_at" IS NOT NULL;

-- TikTok: the account's last read was a phone's, which sees no new video.
ALTER TABLE "content_ig_tallies" ADD COLUMN IF NOT EXISTS "phone_read" boolean NOT NULL DEFAULT false;

-- Whose time of day a row is. Every row until now is YT Channel Tracker's.
ALTER TABLE "content_channel_daily_reads" ADD COLUMN IF NOT EXISTS "tracker" varchar(20) NOT NULL DEFAULT 'youtube';
ALTER TABLE "content_channel_daily_reads" DROP CONSTRAINT IF EXISTS "content_channel_daily_reads_tracker_check";
ALTER TABLE "content_channel_daily_reads" ADD CONSTRAINT "content_channel_daily_reads_tracker_check" CHECK ("tracker" IN ('youtube', 'instagram', 'tiktok'));

-- One time a project in each tracker, where it was one a project.
CREATE UNIQUE INDEX IF NOT EXISTS "content_channel_daily_reads_tracker_project_idx" ON "content_channel_daily_reads" ("owner_id", "tracker", COALESCE("project_id", ''));
DROP INDEX IF EXISTS "content_channel_daily_reads_project_idx";
