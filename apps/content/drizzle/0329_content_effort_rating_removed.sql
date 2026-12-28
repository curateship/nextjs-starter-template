-- YT Channel Tracker's Effort and Rating are gone (workspace/docs/tools.md).
-- Tyler, 28 Dec 2026: "remove the efforts and rating feature", then "yes" to
-- deleting the columns 0295 added for them, which nothing has read or written
-- since. IG and TikTok Account Tracker work their Rating out as they show it
-- and keep nothing here.
DROP INDEX IF EXISTS "content_channel_tally_videos_effort_owed_idx";
ALTER TABLE "content_channel_tally_videos"
  DROP COLUMN IF EXISTS "subtitle_lines",
  DROP COLUMN IF EXISTS "subtitle_languages",
  DROP COLUMN IF EXISTS "timestamps",
  DROP COLUMN IF EXISTS "effort_read_at";
ALTER TABLE "content_channel_tally_runs" DROP COLUMN IF EXISTS "effort";
ALTER TABLE "viral_settings" DROP CONSTRAINT IF EXISTS "ck_viral_settings_tally_rating";
ALTER TABLE "viral_settings" DROP COLUMN IF EXISTS "tally_rating";
