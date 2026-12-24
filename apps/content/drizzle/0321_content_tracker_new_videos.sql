-- YT Channel Tracker gets the new videos of every channel in a project at
-- once, and by itself at a time of day (workspace/docs/tools.md, "New videos";
-- task workspace/tasks/Misc/misc-10.md). Tyler, 24 Dec 2026: "Add a function
-- here to get all newest videos for all channels" and "Add a setting here to
-- automatically get newest videos for all channels at a certain time each day".

-- When the channel's new videos were asked for along with the rest of its
-- project's. Empty once they are read, or handed to the read without a key.
ALTER TABLE "content_channel_tallies" ADD COLUMN IF NOT EXISTS "new_videos_wanted_at" timestamp with time zone;
CREATE INDEX IF NOT EXISTS "content_channel_tallies_new_videos_wanted_idx" ON "content_channel_tallies" ("new_videos_wanted_at") WHERE "new_videos_wanted_at" IS NOT NULL;

-- The time each day a project's channels are read, a row per project that has
-- one. An empty project is the channels filed under none.
CREATE TABLE IF NOT EXISTS "content_channel_daily_reads" (
  "id" varchar(36) PRIMARY KEY,
  "owner_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "project_id" varchar(36) REFERENCES "promo_projects"("id") ON DELETE CASCADE,
  -- Minutes past midnight on the clock of "time_zone".
  "minute_of_day" integer NOT NULL,
  "time_zone" varchar(64) NOT NULL,
  "next_run_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "content_channel_daily_reads_minute_check" CHECK ("minute_of_day" BETWEEN 0 AND 1439)
);
CREATE UNIQUE INDEX IF NOT EXISTS "content_channel_daily_reads_project_idx" ON "content_channel_daily_reads" ("owner_id", COALESCE("project_id", ''));
CREATE INDEX IF NOT EXISTS "content_channel_daily_reads_next_idx" ON "content_channel_daily_reads" ("next_run_at");
