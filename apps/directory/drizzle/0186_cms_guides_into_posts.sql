-- Guides become posts (Tyler, 29 Dec 2026: "the old guides are just test, dont
-- need to forward them. Go for 1"). A post already holds places in order with
-- words, photos and a kind, so Guides goes from the Listings dashboard, the
-- site and the home page, and a post gets the map of its places.
--
-- Each guide is kept as a post of the kind Guides that readers can't see yet:
-- one that was published waits at Ready, and a draft at Writing. No old
-- /guides address forwards.

-- The kind they go under, unless the site has one by that name.
INSERT INTO "post_kinds" ("id", "workspace_id", "name", "slug", "color", "display_order", "created_at", "updated_at")
SELECT gen_random_uuid()::text, site."workspace_id", 'Guides',
  CASE WHEN EXISTS (
    SELECT 1 FROM "post_kinds" AS taken WHERE taken."workspace_id" = site."workspace_id" AND taken."slug" = 'guides'
  ) THEN 'guides-' || left(gen_random_uuid()::text, 8) ELSE 'guides' END,
  'green',
  coalesce((SELECT max(kind."display_order") + 1 FROM "post_kinds" AS kind WHERE kind."workspace_id" = site."workspace_id"), 0),
  now(), now()
FROM (SELECT DISTINCT "workspace_id" FROM "directory_guides") AS site
WHERE NOT EXISTS (
  SELECT 1 FROM "post_kinds" AS kind WHERE kind."workspace_id" = site."workspace_id" AND lower(kind."name") = 'guides'
);

-- An intro of one line that fits is the post's summary. A longer one is its
-- first paragraphs, a line each.
INSERT INTO "posts" (
  "id", "workspace_id", "title", "slug", "cover_image", "summary", "body", "status", "stage",
  "kind_id", "listing_ids", "first_sentence", "created_at", "updated_at"
)
SELECT
  guide."id", guide."workspace_id", guide."title",
  CASE WHEN EXISTS (
    SELECT 1 FROM "posts" AS taken WHERE taken."workspace_id" = guide."workspace_id" AND taken."slug" = guide."slug"
  ) OR EXISTS (
    SELECT 1 FROM "old_addresses" AS old
    WHERE old."workspace_id" = guide."workspace_id" AND old."kind" = 'post' AND old."old_slug" = guide."slug"
  ) THEN left(guide."slug", 150) || '-' || left(guide."id", 8) ELSE guide."slug" END,
  guide."cover_image",
  CASE WHEN intro."short" THEN intro."words" ELSE '' END,
  jsonb_build_object('type', 'doc', 'content',
    CASE WHEN intro."short" THEN '[]'::jsonb ELSE coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'type', 'paragraph',
        'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', btrim(line."words")))
      ) ORDER BY line."at")
      FROM regexp_split_to_table(intro."words", '\s*\n\s*') WITH ORDINALITY AS line("words", "at")
      WHERE btrim(line."words") <> ''
    ), '[]'::jsonb) END || places."cards"),
  'draft',
  CASE WHEN guide."status" = 'published' THEN 'ready' ELSE 'writing' END,
  (SELECT kind."id" FROM "post_kinds" AS kind
    WHERE kind."workspace_id" = guide."workspace_id" AND lower(kind."name") = 'guides' LIMIT 1),
  places."ids",
  CASE WHEN intro."short" THEN '' ELSE left(coalesce(
    substring(split_part(intro."words", E'\n', 1) from '^.*?[.!?](?=\s|$)'), split_part(intro."words", E'\n', 1)), 300) END,
  guide."created_at", guide."updated_at"
FROM "directory_guides" AS guide
CROSS JOIN LATERAL (
  SELECT btrim(guide."intro", E' \t\r\n') AS "words",
    char_length(btrim(guide."intro", E' \t\r\n')) <= 300 AND btrim(guide."intro", E' \t\r\n') !~ '\n' AS "short"
) AS intro
CROSS JOIN LATERAL (
  SELECT
    coalesce(jsonb_agg(item."listing_id" ORDER BY item."position"), '[]'::jsonb) AS "ids",
    coalesce(jsonb_agg(jsonb_build_object(
      'type', 'listingCard', 'attrs', jsonb_build_object('listingId', item."listing_id")
    ) ORDER BY item."position"), '[]'::jsonb) AS "cards"
  FROM "directory_guide_items" AS item WHERE item."guide_id" = guide."id"
) AS places;

-- A post's views are counted by the addresses it has held, from the day it is made.
INSERT INTO "post_addresses" ("id", "workspace_id", "post_id", "slug", "from_day")
SELECT gen_random_uuid()::text, post."workspace_id", post."id", post."slug", current_date
FROM "posts" AS post JOIN "directory_guides" AS guide ON guide."id" = post."id"
ON CONFLICT DO NOTHING;

-- The Latest guides rows on home pages, Guides in a site's dragged order of the
-- Listings tabs, and the forwards between guides' own addresses.
DELETE FROM "page_blocks" WHERE "kind" = 'app' AND "app_kind" = 'guides';
UPDATE "directory_listing_pages" SET "sections" = "sections"
  || jsonb_build_object('tabs', coalesce("sections" -> 'tabs', '[]'::jsonb) - 'guides')
  || jsonb_build_object('hidden', coalesce("sections" -> 'hidden', '[]'::jsonb) - 'guides')
  || jsonb_build_object('order', coalesce("sections" -> 'order', '[]'::jsonb) - 'guides')
WHERE "sections"::text LIKE '%"guides"%';
DELETE FROM "old_addresses" WHERE "kind" = 'guide';
ALTER TABLE "old_addresses" DROP CONSTRAINT IF EXISTS "old_addresses_kind_check";
ALTER TABLE "old_addresses" ADD CONSTRAINT "old_addresses_kind_check"
  CHECK ("kind" IN ('listing', 'event', 'post', 'promotion', 'job', 'property', 'category', 'festival', 'series', 'post-kind'));

DROP TABLE "directory_guide_items";
DROP TABLE "directory_guides";
