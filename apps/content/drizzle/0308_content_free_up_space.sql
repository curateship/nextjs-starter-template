-- Free up space (workspace/docs/free-up-space.md; task
-- workspace/tasks/Features/11-free-up-space.md). Tyler, 10 Dec 2026: "I need a
-- function to remove all raw and best quality export with one click to free up
-- space. We just keep the 720p for playback refference".

-- When a file's original was deleted from storage. The library row stays,
-- because its smooth copy hangs off it; from then on everything reads the
-- 720p smooth copy instead. Null while the original is there.
ALTER TABLE "video_media_proxies" ADD COLUMN IF NOT EXISTS "original_removed_at" timestamp with time zone;

-- One row per video per press of Free up space: the plan the window showed,
-- the 720p copies made for it, and how the worker got on. It prepares at once,
-- waits a day with Undo on the video's ⋮, then deletes.
CREATE TABLE IF NOT EXISTS "video_space_frees" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "video_id" varchar(36) NOT NULL REFERENCES "video_project_videos"("id") ON DELETE CASCADE,
  "status" varchar(20) NOT NULL DEFAULT 'preparing',
  "plan" jsonb NOT NULL,
  "include_shared" boolean NOT NULL DEFAULT false,
  "time_zone" varchar(64) NOT NULL DEFAULT 'UTC',
  "made" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "kept" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "freed_bytes" bigint,
  "problems" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "delete_after" timestamp with time zone,
  "next_check_at" timestamp with time zone NOT NULL,
  "lease_token" varchar(36),
  "lease_expires_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "finished_at" timestamp with time zone,
  CONSTRAINT "video_space_frees_status_check" CHECK ("status" IN ('preparing', 'waiting', 'deleting', 'done', 'undone', 'failed'))
);
CREATE INDEX IF NOT EXISTS "ix_video_space_frees_video" ON "video_space_frees" ("video_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "ix_video_space_frees_status" ON "video_space_frees" ("status", "next_check_at");
-- One press at a time per video: a second press while one prepares, waits or
-- deletes is refused.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_video_space_frees_running" ON "video_space_frees" ("video_id") WHERE "status" IN ('preparing', 'waiting', 'deleting');
