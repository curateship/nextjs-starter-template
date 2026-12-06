-- The original's own frame size, read from the file when its smooth copy is
-- made, so the Export window knows when a clip was filmed in 4K
-- (workspace/docs/4k-export.md). Null until read; 0 when it could not be.
-- Files made before are read once by the media worker.

ALTER TABLE "video_media_proxies" ADD COLUMN IF NOT EXISTS "source_width" integer;
ALTER TABLE "video_media_proxies" ADD COLUMN IF NOT EXISTS "source_height" integer;
