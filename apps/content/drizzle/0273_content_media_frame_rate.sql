-- How many frames a second each video was filmed at, and how long its smooth
-- copy runs, so a video's frame rate can follow its footage and the export
-- window can guess a file's size (workspace/docs/frame-rate.md,
-- workspace/docs/export-size-estimate.md). Tyler, 3 Dec 2026: "Shouldnt this
-- be set within the timeline itself or the format the video is recorded
-- rather than export?" and "this should show the estimated file size".
--
-- frame_rate: ffprobe's average frame rate of the original, such as 29.97 or
-- 59.94. Null until it is read; 0 when it could not be read.
-- duration_ms: how long the smooth copy runs. Null until it is read.
ALTER TABLE "video_media_proxies" ADD COLUMN IF NOT EXISTS "frame_rate" real;
ALTER TABLE "video_media_proxies" ADD COLUMN IF NOT EXISTS "duration_ms" integer;
ALTER TABLE "video_media_proxies" DROP CONSTRAINT IF EXISTS "video_media_proxies_frame_rate_check";
ALTER TABLE "video_media_proxies" ADD CONSTRAINT "video_media_proxies_frame_rate_check"
  CHECK ("frame_rate" IS NULL OR "frame_rate" >= 0);
ALTER TABLE "video_media_proxies" DROP CONSTRAINT IF EXISTS "video_media_proxies_duration_ms_check";
ALTER TABLE "video_media_proxies" ADD CONSTRAINT "video_media_proxies_duration_ms_check"
  CHECK ("duration_ms" IS NULL OR "duration_ms" >= 0);
