-- A 4K export (workspace/docs/4k-export.md). The quality check gains "4k";
-- every quality it took before still passes. Ships with the deploy that
-- renders it: before that, the running export server has no 4K settings.

ALTER TABLE "video_render_jobs" DROP CONSTRAINT IF EXISTS "video_render_jobs_quality_check";
ALTER TABLE "video_render_jobs" ADD CONSTRAINT "video_render_jobs_quality_check"
  CHECK ("quality" in ('high', 'medium', 'low', '4k'));
