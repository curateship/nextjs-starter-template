-- A Short points to its long video (workspace/docs/youtube/youtube-module.md,
-- Features/08 Part 4): the long video's YouTube link the upload sets as
-- Studio's Related video, "" for none, and why it was not set, "" when it was
-- or none was asked for.
ALTER TABLE "promo_youtube_posts" ADD COLUMN IF NOT EXISTS "related_video_url" varchar(600) NOT NULL DEFAULT '';
ALTER TABLE "promo_youtube_posts" ADD COLUMN IF NOT EXISTS "related_video_note" text NOT NULL DEFAULT '';
