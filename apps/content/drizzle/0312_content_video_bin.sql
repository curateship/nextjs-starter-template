-- A finished video or carousel deleted from its card on a project's Content
-- waits in the project's Bin for 30 days with its exports and posting history,
-- and Put back returns all of it (workspace/tasks/Content/09-one-list-no-archive.md,
-- Part 5; Tyler, 16 Dec 2026: "Bin for 30 days"). Null while it is not in the Bin.
ALTER TABLE "video_project_videos" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;
ALTER TABLE "video_carousels" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;
CREATE INDEX IF NOT EXISTS "ix_video_project_videos_bin" ON "video_project_videos" ("deleted_at") WHERE "deleted_at" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "ix_video_carousels_bin" ON "video_carousels" ("deleted_at") WHERE "deleted_at" IS NOT NULL;
