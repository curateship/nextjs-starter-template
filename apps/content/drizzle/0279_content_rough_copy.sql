-- A rough 360p copy first (workspace/docs/big-files.md, "A rough copy
-- first"; workspace/tasks/Features/01-content-features.md, Part 6). A video
-- over 1GB gets a quick 360p copy before its smooth copy, so it can be
-- scrubbed in minutes. The editor plays it until the smooth copy is ready,
-- and it is deleted then. Exports never read it.
ALTER TABLE "video_media_proxies" ADD COLUMN IF NOT EXISTS "rough_path" text;
ALTER TABLE "video_media_proxies" ADD COLUMN IF NOT EXISTS "rough_size" bigint;

-- Its own step while it is made, so the Media panel can say so.
ALTER TABLE "video_media_proxies" DROP CONSTRAINT IF EXISTS "video_media_proxies_stage_check";
ALTER TABLE "video_media_proxies" ADD CONSTRAINT "video_media_proxies_stage_check"
  CHECK ("stage" IS NULL OR "stage" IN ('downloading', 'rough', 'converting', 'saving'));
