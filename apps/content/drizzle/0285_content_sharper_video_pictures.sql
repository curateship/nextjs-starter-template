-- Every video's picture is made again at 1280 across at most, up from 320
-- (Tyler, 5 Dec 2026: "can we capture a higher quality thumbnail";
-- `src/server/video/project-thumbnails.ts`, `grabFrame`). Each ready picture
-- goes back in the queue with a fresh count of tries. Its old file stays on
-- the list until the media worker's new one replaces it, as when a video's
-- first clip changes.
UPDATE "video_video_thumbnails"
SET "status" = 'queued',
  "attempts" = 0,
  "error" = NULL,
  "lease_token" = NULL,
  "lease_expires_at" = NULL,
  "updated_at" = now()
WHERE "status" = 'ready' AND "source_media_id" IS NOT NULL;
