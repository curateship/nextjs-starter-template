-- Retention fills itself in (workspace/docs/retention-curve.md, "From the
-- app's own posts"; workspace/tasks/Features/01-content-features.md, Part 4).
-- A link the app filled in from its own YouTube post names that post; a
-- pasted link names none. Only the filled-in ones are read again on their own.
ALTER TABLE "video_export_youtube" ADD COLUMN IF NOT EXISTS "from_post_id" varchar(36);

-- When the app last tried to fill in this post's export link. Set once the
-- channel answered for it, so a video on another channel, or a link removed
-- by hand, is not tried again.
ALTER TABLE "promo_youtube_posts" ADD COLUMN IF NOT EXISTS "retention_tried_at" timestamp with time zone;
