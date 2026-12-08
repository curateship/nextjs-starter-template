-- The Clip preview recipe (workspace/docs/clip-preview.md;
-- workspace/tasks/Features/05-clip-preview.md). Tyler, 8 Dec 2026: "One for
-- every video". NULL until somebody saves on Settings → YouTube; the
-- starting recipe applies until then.

ALTER TABLE "video_settings" ADD COLUMN IF NOT EXISTS "clip_preview" jsonb;
