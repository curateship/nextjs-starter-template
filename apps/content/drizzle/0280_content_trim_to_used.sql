-- Trim originals to what's used (workspace/docs/trim-to-used.md;
-- workspace/tasks/Features/01-content-features.md, Part 7). One row per
-- press of "Trim to what's used" in a video's ⋮: the plan the window showed,
-- and how the worker got on cutting each file down to the parts the video
-- uses.
CREATE TABLE IF NOT EXISTS "video_media_trims" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "video_id" varchar(36) NOT NULL REFERENCES "video_project_videos"("id") ON DELETE CASCADE,
  "status" varchar(20) NOT NULL DEFAULT 'queued',
  "plan" jsonb NOT NULL,
  "freed_bytes" bigint,
  "error" text,
  "lease_token" varchar(36),
  "lease_expires_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "finished_at" timestamp with time zone,
  CONSTRAINT "video_media_trims_status_check" CHECK ("status" IN ('queued', 'working', 'done', 'failed'))
);
CREATE INDEX IF NOT EXISTS "ix_video_media_trims_video" ON "video_media_trims" ("video_id", "created_at" DESC);
