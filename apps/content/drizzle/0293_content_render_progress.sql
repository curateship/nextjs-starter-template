-- How far a running export has got (workspace/docs/export-progress.md): the
-- step it is on and, while it makes the picture, how much of the film is
-- done out of how much. Nullable, so the running export server, which never
-- writes them, is unaffected until the deploy that does.

ALTER TABLE "video_render_jobs" ADD COLUMN IF NOT EXISTS "progress_stage" text;
ALTER TABLE "video_render_jobs" ADD COLUMN IF NOT EXISTS "progress_ms" integer;
ALTER TABLE "video_render_jobs" ADD COLUMN IF NOT EXISTS "progress_of_ms" integer;
