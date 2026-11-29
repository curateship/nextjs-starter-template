-- Research's Creators folds into YT Channel Tracker, and Research reads
-- YouTube alone (workspace/docs/tools.md). Tyler, 29 Nov 2026: "If we already
-- have the weekly tally. We dont need this follow function anymore", "Turn
-- each into a tally", and "we should focus on YT onnly and anything IG and
-- Tiktok related gets removed".

-- A tally can wait unread: a followed creator turned into one below has no
-- run until the weekly run, or Run again, reads it.
ALTER TABLE "content_channel_tallies" ALTER COLUMN "last_run_at" DROP NOT NULL;

-- Each YouTube creator a project follows becomes one saved tally per person,
-- filed under the project that followed it first. A channel that already has
-- a saved tally keeps it, and is filed under that project only if it is filed
-- under none. A creator followed by handle alone, with no channel id, is left
-- out: a tally needs YouTube's channel id.
UPDATE "content_channel_tallies" AS t
SET "project_id" = f."project_id", "updated_at" = now()
FROM (
  SELECT DISTINCT ON (c."owner_id", c."platform_channel_id")
    c."owner_id", c."platform_channel_id" AS "channel_id", pc."project_id"
  FROM "viral_project_creators" pc
  JOIN "viral_creators" c ON c."id" = pc."creator_id"
  WHERE c."platform" = 'youtube' AND c."platform_channel_id" LIKE 'UC%'
  ORDER BY c."owner_id", c."platform_channel_id", pc."created_at"
) AS f
WHERE t."owner_id" = f."owner_id"
  AND t."channel_id" = f."channel_id"
  AND t."saved_at" IS NOT NULL
  AND t."project_id" IS NULL
  AND EXISTS (SELECT 1 FROM "promo_projects" p WHERE p."id" = f."project_id");

INSERT INTO "content_channel_tallies" (
  "id", "owner_id", "project_id", "channel_id", "handle", "title", "subscribers",
  "watched_out_of_100", "is_sample", "saved_at", "last_run_at", "created_at", "updated_at"
)
SELECT
  gen_random_uuid()::text,
  f."owner_id",
  (SELECT p."id" FROM "promo_projects" p WHERE p."id" = f."project_id"),
  f."channel_id",
  f."handle",
  f."title",
  f."subscribers",
  5,
  false,
  now(),
  NULL,
  now(),
  now()
FROM (
  SELECT DISTINCT ON (c."owner_id", c."platform_channel_id")
    c."owner_id",
    c."platform_channel_id" AS "channel_id",
    left(c."handle", 100) AS "handle",
    left(coalesce(c."display_name", '@' || c."handle"), 200) AS "title",
    c."follower_count" AS "subscribers",
    pc."project_id"
  FROM "viral_project_creators" pc
  JOIN "viral_creators" c ON c."id" = pc."creator_id"
  WHERE c."platform" = 'youtube' AND c."platform_channel_id" LIKE 'UC%'
  ORDER BY c."owner_id", c."platform_channel_id", pc."created_at"
) AS f
WHERE NOT EXISTS (
  SELECT 1 FROM "content_channel_tallies" t
  WHERE t."owner_id" = f."owner_id" AND t."channel_id" = f."channel_id" AND t."saved_at" IS NOT NULL
);

-- Follow goes: the creators, their posts (with Sounds' sound names and the
-- kept TikTok covers) and which project follows whom.
DROP TABLE IF EXISTS "viral_project_creators";
DROP TABLE IF EXISTS "viral_creator_posts";
DROP TABLE IF EXISTS "viral_creators";

-- Research's TikTok and Instagram go. Pasted TikTok and Instagram videos leave
-- their projects; the saved copies stay, as a saved video is its owner's.
DELETE FROM "viral_project_links" AS l
USING "viral_videos" AS v
WHERE v."id" = l."saved_video_id" AND v."platform" IN ('tiktok', 'instagram');
DELETE FROM "viral_project_results" WHERE "platform" IN ('tiktok', 'instagram');
DELETE FROM "viral_project_hidden_channels" WHERE "platform" IN ('tiktok', 'instagram');
DELETE FROM "viral_channel_usual" WHERE "platform" IN ('tiktok', 'instagram');
UPDATE "viral_projects"
SET "socials" = "socials" - 'tiktok', "paused_socials" = "paused_socials" - 'tiktok'
WHERE "socials" ? 'tiktok' OR "paused_socials" ? 'tiktok';
ALTER TABLE "viral_projects" ALTER COLUMN "socials" SET DEFAULT '["youtube"]'::jsonb;
