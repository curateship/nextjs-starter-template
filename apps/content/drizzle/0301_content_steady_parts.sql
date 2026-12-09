-- A steadied copy covers the part of a video a clip plays, not the whole
-- file (steady-shaky-footage.md): two passes over a 20 minute 4K walk ran for
-- hours and failed, for a 3 second clip. Each row is one copy, keyed by the
-- file and the part, "<media id>:<from ms>-<to ms>"; a copy of the whole file
-- keeps the file's id and has no part. Copies already made stay as whole-file
-- copies. Copies still queued, being made or failed go: the editor asks for
-- the part it needs next time a clip with Steady on shows.
ALTER TABLE "video_media_steady_copies" ADD COLUMN IF NOT EXISTS "id" varchar(80);
ALTER TABLE "video_media_steady_copies" ADD COLUMN IF NOT EXISTS "from_ms" integer;
ALTER TABLE "video_media_steady_copies" ADD COLUMN IF NOT EXISTS "to_ms" integer;
DELETE FROM "video_media_steady_copies" WHERE "status" <> 'ready';
UPDATE "video_media_steady_copies" SET "id" = "media_id" WHERE "id" IS NULL;
ALTER TABLE "video_media_steady_copies" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "video_media_steady_copies" DROP CONSTRAINT IF EXISTS "video_media_steady_copies_pkey";
ALTER TABLE "video_media_steady_copies" ADD CONSTRAINT "video_media_steady_copies_pkey" PRIMARY KEY ("id");
CREATE INDEX IF NOT EXISTS "ix_video_media_steady_copies_media" ON "video_media_steady_copies" ("media_id");
ALTER TABLE "video_media_steady_copies" DROP CONSTRAINT IF EXISTS "video_media_steady_copies_part_check";
ALTER TABLE "video_media_steady_copies" ADD CONSTRAINT "video_media_steady_copies_part_check"
  CHECK (("from_ms" IS NULL AND "to_ms" IS NULL) OR ("from_ms" >= 0 AND "to_ms" > "from_ms"));
