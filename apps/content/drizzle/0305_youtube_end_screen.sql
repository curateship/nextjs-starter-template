-- The end screen set on upload (workspace/docs/youtube/end-screen.md,
-- Features/08 Part 7): whether New post's End screen tick was on, and why it
-- was not set, "" when it was or none was asked for. Uploads before this had
-- none asked, so they read false.
ALTER TABLE "promo_youtube_posts" ADD COLUMN IF NOT EXISTS "end_screen" boolean NOT NULL DEFAULT false;
ALTER TABLE "promo_youtube_posts" ADD COLUMN IF NOT EXISTS "end_screen_note" text NOT NULL DEFAULT '';
