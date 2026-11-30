-- Finding each older video's month without reading every one in full
-- (workspace/docs/tools.md; Tyler, 29 Nov 2026: "a channel does not need to
-- read all 1600 videos. It just needs to read each month individually").
--
-- tab_place: the video's place on its tab, newest first, from the read
-- without a key; null for a read with the key and for rows written before.
-- detail gains 'month' (its month is known from the read videos around it,
-- not its day) and 'skipped' (YouTube would not show it, so it is never read
-- again).
ALTER TABLE "content_channel_tally_videos" ADD COLUMN IF NOT EXISTS "tab_place" integer;
ALTER TABLE "content_channel_tally_videos" DROP CONSTRAINT IF EXISTS "content_channel_tally_videos_detail_check";
ALTER TABLE "content_channel_tally_videos" ADD CONSTRAINT "content_channel_tally_videos_detail_check" CHECK ("detail" IN ('exact', 'waiting', 'rough', 'month', 'skipped'));
