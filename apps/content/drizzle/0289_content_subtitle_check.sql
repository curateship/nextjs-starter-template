-- The subtitle check's three numbers (workspace/docs/subtitles.md, Part 10 of
-- Features/02): characters a line, lines a subtitle and characters a second,
-- saved on Settings → Subtitles. NULL until somebody saves; the starting
-- numbers (42, 2 and 20) apply until then.

ALTER TABLE "video_settings" ADD COLUMN IF NOT EXISTS "subtitle_check" jsonb;
