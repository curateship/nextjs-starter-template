-- YT Channel Tracker's Effort (workspace/docs/tools.md, "Effort";
-- workspace/tasks/Tools/06-yt-tracker-effort-rating.md). Tyler, 7 Dec 2026:
-- "Add a new parameter rating for "Effort"".
--
-- Each video's effort facts, null until known, never 0 for "not read":
--   subtitle_lines      lines in the subtitle file the channel uploaded (0 with none)
--   subtitle_languages  languages the channel uploaded subtitles in (0 with none)
--   timestamps          description lines holding a time such as 0:00
--   effort_read_at      when the video was read in full for them, or tried
-- Each run keeps the sums its Effort is worked out from (effort), and the
-- Rating setting picks views for the effort (null) or views only ('views').

ALTER TABLE "content_channel_tally_videos" ADD COLUMN IF NOT EXISTS "subtitle_lines" integer;
ALTER TABLE "content_channel_tally_videos" ADD COLUMN IF NOT EXISTS "subtitle_languages" integer;
ALTER TABLE "content_channel_tally_videos" ADD COLUMN IF NOT EXISTS "timestamps" integer;
ALTER TABLE "content_channel_tally_videos" ADD COLUMN IF NOT EXISTS "effort_read_at" timestamp with time zone;

-- The worker's fill-in finds a tally's long videos still owed a full read.
CREATE INDEX IF NOT EXISTS "content_channel_tally_videos_effort_owed_idx"
  ON "content_channel_tally_videos" ("tally_id", "posted_at")
  WHERE "kind" = 'long' AND "effort_read_at" IS NULL AND ("subtitle_lines" IS NULL OR "timestamps" IS NULL);

ALTER TABLE "content_channel_tally_runs" ADD COLUMN IF NOT EXISTS "effort" jsonb;

ALTER TABLE "viral_settings" ADD COLUMN IF NOT EXISTS "tally_rating" varchar(10);
ALTER TABLE "viral_settings" DROP CONSTRAINT IF EXISTS "ck_viral_settings_tally_rating";
ALTER TABLE "viral_settings" ADD CONSTRAINT "ck_viral_settings_tally_rating" CHECK ("tally_rating" IS NULL OR "tally_rating" IN ('views'));
