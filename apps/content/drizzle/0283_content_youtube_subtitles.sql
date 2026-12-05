-- Subtitles to YouTube (workspace/docs/youtube/subtitles.md;
-- workspace/tasks/Features/01-content-features.md, Part 13). Each caption
-- track the upload tried, in order: its language, whether it went up, and
-- why not. [] for a video with no subtitles, and for every older upload.
ALTER TABLE "promo_youtube_posts" ADD COLUMN IF NOT EXISTS "subtitle_tracks" jsonb NOT NULL DEFAULT '[]'::jsonb;
