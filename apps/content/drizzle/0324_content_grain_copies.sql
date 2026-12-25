-- Clean up grain (workspace/docs/clean-up-grain.md; task Features/18 Part 4).
-- The preview plays a copy of the part a clip plays with its speckle taken
-- out, kept in the steadied copies' table because it follows the same rules
-- for parts and sharing. Every copy already made was steadied and nothing
-- else, which is what the defaults say.
ALTER TABLE "video_media_steady_copies" ADD COLUMN IF NOT EXISTS "steady" boolean NOT NULL DEFAULT true;
ALTER TABLE "video_media_steady_copies" ADD COLUMN IF NOT EXISTS "grain" varchar(10);
ALTER TABLE "video_media_steady_copies" DROP CONSTRAINT IF EXISTS "video_media_steady_copies_kind_check";
ALTER TABLE "video_media_steady_copies" ADD CONSTRAINT "video_media_steady_copies_kind_check"
  CHECK (("steady" OR "grain" IS NOT NULL) AND ("grain" IS NULL OR "grain" IN ('light', 'medium', 'strong')));
