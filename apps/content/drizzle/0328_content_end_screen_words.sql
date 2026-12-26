-- The words last typed over the end screen backdrop's two spots
-- (workspace/docs/youtube/end-screen.md, Features/19 Part 4), which the next
-- video's backdrop starts with. NULL until somebody types some; "Watch next"
-- and "Subscribe" apply until then.
ALTER TABLE "video_settings" ADD COLUMN IF NOT EXISTS "end_screen_words" jsonb;
