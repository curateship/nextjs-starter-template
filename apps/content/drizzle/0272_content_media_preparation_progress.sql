-- How far the worker has got with a video's smooth copy and its frames, so the
-- editor's Media panel can say it (workspace/docs/getting-media-ready.md).
-- Tyler, 2 Dec 2026: "it kept saying getting ready to scrub for 20 mins now
-- ... if it takes a long time then there needs to be a percentage meter so we
-- know its progression".
--
-- stage: the step under way while the row is 'generating': downloading the
-- file to the worker's disk, converting it with ffmpeg, or saving the result
-- to the bucket. Null before the first step reports.
-- progress: that step's percent, 0 to 100, or null when the step cannot say.
ALTER TABLE "video_media_proxies" ADD COLUMN IF NOT EXISTS "stage" varchar(20);
ALTER TABLE "video_media_proxies" ADD COLUMN IF NOT EXISTS "progress" smallint;
ALTER TABLE "video_media_proxies" DROP CONSTRAINT IF EXISTS "video_media_proxies_stage_check";
ALTER TABLE "video_media_proxies" ADD CONSTRAINT "video_media_proxies_stage_check"
  CHECK ("stage" IS NULL OR "stage" IN ('downloading', 'converting', 'saving'));
ALTER TABLE "video_media_proxies" DROP CONSTRAINT IF EXISTS "video_media_proxies_progress_check";
ALTER TABLE "video_media_proxies" ADD CONSTRAINT "video_media_proxies_progress_check"
  CHECK ("progress" IS NULL OR ("progress" >= 0 AND "progress" <= 100));

ALTER TABLE "video_media_filmstrips" ADD COLUMN IF NOT EXISTS "stage" varchar(20);
ALTER TABLE "video_media_filmstrips" ADD COLUMN IF NOT EXISTS "progress" smallint;
ALTER TABLE "video_media_filmstrips" DROP CONSTRAINT IF EXISTS "video_media_filmstrips_stage_check";
ALTER TABLE "video_media_filmstrips" ADD CONSTRAINT "video_media_filmstrips_stage_check"
  CHECK ("stage" IS NULL OR "stage" IN ('downloading', 'converting', 'saving'));
ALTER TABLE "video_media_filmstrips" DROP CONSTRAINT IF EXISTS "video_media_filmstrips_progress_check";
ALTER TABLE "video_media_filmstrips" ADD CONSTRAINT "video_media_filmstrips_progress_check"
  CHECK ("progress" IS NULL OR ("progress" >= 0 AND "progress" <= 100));
