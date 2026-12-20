-- Archived videos (workspace/docs/archived-videos.md; task
-- workspace/tasks/Features/13-archived-videos.md). Tyler, 19 Dec 2026: "Add a
-- new status called "Archived" this feature is for videos that is already
-- added to youtube outside of the app, to save space be removing all the
-- videos".

-- When a video was marked Archived by hand, and the two addresses typed on its
-- "YouTube and cloud drive" card. Not "archived_at", which is the older date a
-- video was hidden from the editor's Videos list and deletes nothing.
ALTER TABLE "video_project_videos" ADD COLUMN IF NOT EXISTS "marked_archived_at" timestamp with time zone;
ALTER TABLE "video_project_videos" ADD COLUMN IF NOT EXISTS "youtube_url" text;
ALTER TABLE "video_project_videos" ADD COLUMN IF NOT EXISTS "cloud_drive_url" text;

-- When a finished export's file was deleted because its video is Archived. The
-- row stays: the status, the posts, the YouTube numbers and the subtitle
-- file's timing are all read through it. So a finished export may have no file
-- once this is set.
ALTER TABLE "video_render_jobs" ADD COLUMN IF NOT EXISTS "file_removed_at" timestamp with time zone;
ALTER TABLE "video_render_jobs" DROP CONSTRAINT IF EXISTS "video_render_jobs_ready_check";
ALTER TABLE "video_render_jobs" ADD CONSTRAINT "video_render_jobs_ready_check"
  CHECK ("status" <> 'ready' OR "storage_path" IS NOT NULL OR "file_removed_at" IS NOT NULL);

-- Which press a row is: Free up space, which every row before this one is, or
-- Archived. Both wait a day with Undo, and one of either runs per video.
ALTER TABLE "video_space_frees" ADD COLUMN IF NOT EXISTS "kind" varchar(10) NOT NULL DEFAULT 'free';
ALTER TABLE "video_space_frees" DROP CONSTRAINT IF EXISTS "video_space_frees_kind_check";
ALTER TABLE "video_space_frees" ADD CONSTRAINT "video_space_frees_kind_check" CHECK ("kind" IN ('free', 'archive'));
