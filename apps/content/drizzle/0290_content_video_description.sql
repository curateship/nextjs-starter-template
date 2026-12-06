-- A video's YouTube description, typed in the editor's Description tab and
-- saved as typed (workspace/docs/youtube-description.md). Null until written.
ALTER TABLE "video_project_videos" ADD COLUMN IF NOT EXISTS "description" text;
