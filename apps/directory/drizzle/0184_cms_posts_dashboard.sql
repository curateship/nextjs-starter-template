-- The Posts dashboard and what goes with it (task posts/01; Tyler, 29 Dec
-- 2026: "Turn post content type into 3 pannel design pattern"): stages, a
-- change that waits for Update, kinds, series, post templates, the
-- dashboard's left page, and every address a post has had.

-- A kind of post, such as News or Interview. Each site keeps its own list, the
-- same shape as job_kinds, with an address for the kind's own page.
CREATE TABLE IF NOT EXISTS "post_kinds" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "name" varchar(60) NOT NULL,
  "slug" varchar(160) NOT NULL,
  "color" varchar(20) NOT NULL DEFAULT 'slate',
  "display_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

-- "News" and "news" are one kind.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_post_kinds_workspace_name"
  ON "post_kinds" ("workspace_id", lower("name"));
CREATE UNIQUE INDEX IF NOT EXISTS "ux_post_kinds_workspace_slug"
  ON "post_kinds" ("workspace_id", "slug");

-- Several posts told in order. A post is in one series at most, so the link is
-- a column on the post, and deleting the series leaves its posts alone.
CREATE TABLE IF NOT EXISTS "post_series" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "title" varchar(200) NOT NULL,
  "slug" varchar(160) NOT NULL,
  "intro" text NOT NULL DEFAULT '',
  "cover_image" varchar(600) NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "ux_post_series_workspace_slug"
  ON "post_series" ("workspace_id", "slug");

-- Headings, and any words under them, that a new post can start from.
CREATE TABLE IF NOT EXISTS "post_templates" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "name" varchar(80) NOT NULL,
  "body" jsonb NOT NULL,
  "display_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE INDEX IF NOT EXISTS "ix_post_templates_workspace"
  ON "post_templates" ("workspace_id", "display_order");

-- The dashboard's left page, one per site, the same shape as
-- directory_event_pages. A site with no row shows the starting page.
CREATE TABLE IF NOT EXISTS "directory_post_pages" (
  "workspace_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "body" text NOT NULL DEFAULT '',
  "cover_url" text,
  "cover_images" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "locked" boolean NOT NULL DEFAULT false,
  "widgets" jsonb,
  "sections" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "updated_at" timestamp with time zone NOT NULL
);

-- How a site's posts look to readers, in Settings, Directory. A site with no
-- row, or a row that leaves something out, has the starting answers in
-- src/lib/posts/post-settings.ts.
CREATE TABLE IF NOT EXISTS "post_settings" (
  "workspace_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "settings" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "updated_at" timestamp with time zone NOT NULL
);

-- 'stage' is where a draft has got to. A published post is kept at 'ready',
-- which is where it goes when it is taken down.
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "stage" varchar(20) NOT NULL DEFAULT 'writing';
-- What has been typed on a published post and not put up yet: only the parts
-- that differ from the live post. No public read may ever return it.
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "pending" jsonb;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "kind_id" varchar(36)
  REFERENCES "post_kinds"("id") ON DELETE SET NULL;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "series_id" varchar(36)
  REFERENCES "post_series"("id") ON DELETE SET NULL;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "series_position" integer NOT NULL DEFAULT 0;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "custom_values" jsonb NOT NULL DEFAULT '{}'::jsonb;

-- The cover: who took it, the spot every crop keeps in view (in percent), its
-- shape on the post's own page, and a video that plays in its place.
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "cover_credit" varchar(120) NOT NULL DEFAULT '';
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "cover_credit_url" varchar(600) NOT NULL DEFAULT '';
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "cover_focus_x" smallint NOT NULL DEFAULT 50;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "cover_focus_y" smallint NOT NULL DEFAULT 50;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "cover_shape" varchar(20) NOT NULL DEFAULT 'wide';
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "cover_video" varchar(300) NOT NULL DEFAULT '';

-- Titles of its own for cards and for Google. Empty means the post's title.
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "card_title" varchar(80) NOT NULL DEFAULT '';
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "seo_title" varchar(200) NOT NULL DEFAULT '';
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "seo_description" varchar(300) NOT NULL DEFAULT '';

ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "keep_off_home" boolean NOT NULL DEFAULT false;
-- The last day it is featured, or the days it is featured every year as
-- 'MM-DD'. Neither set is featured with no end, as every post was before.
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "featured_until" date;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "featured_from_day" varchar(5);
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "featured_to_day" varchar(5);

-- When Update last changed what readers see, and when somebody last said
-- "Still right". updated_at moves on every save, so readers never see it.
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "revised_at" timestamp with time zone;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "checked_at" timestamp with time zone;

-- Worked out from the words on every save, so a list never opens a body: the
-- first sentence, every address the post links to, and the listings on its cards.
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "first_sentence" varchar(300) NOT NULL DEFAULT '';
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "links" jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "listing_ids" jsonb NOT NULL DEFAULT '[]'::jsonb;

UPDATE "posts" SET "stage" = 'ready' WHERE "status" = 'published';

ALTER TABLE "posts" DROP CONSTRAINT IF EXISTS "posts_stage_check";
ALTER TABLE "posts" ADD CONSTRAINT "posts_stage_check"
  CHECK ("stage" IN ('idea', 'writing', 'ready'));
ALTER TABLE "posts" DROP CONSTRAINT IF EXISTS "posts_cover_shape_check";
ALTER TABLE "posts" ADD CONSTRAINT "posts_cover_shape_check"
  CHECK ("cover_shape" IN ('wide', 'tall', 'full'));
ALTER TABLE "posts" DROP CONSTRAINT IF EXISTS "posts_cover_focus_check";
ALTER TABLE "posts" ADD CONSTRAINT "posts_cover_focus_check"
  CHECK ("cover_focus_x" BETWEEN 0 AND 100 AND "cover_focus_y" BETWEEN 0 AND 100);
-- A draft holds what was typed itself, so only a published post has a change waiting.
ALTER TABLE "posts" DROP CONSTRAINT IF EXISTS "posts_pending_check";
ALTER TABLE "posts" ADD CONSTRAINT "posts_pending_check"
  CHECK ("pending" IS NULL OR "status" = 'published');

CREATE INDEX IF NOT EXISTS "ix_posts_kind" ON "posts" ("kind_id");
CREATE INDEX IF NOT EXISTS "ix_posts_series" ON "posts" ("series_id", "series_position");

-- The first sentence of the first paragraph with words in it, by the same rule
-- as src/lib/posts/first-sentence.ts. The next save works it out again.
UPDATE "posts" SET "first_sentence" = coalesce((
  SELECT left(coalesce(substring(said."words" from '^.*?[.!?](?=\s|$)'), said."words"), 300)
  FROM (
    SELECT block."at", btrim(regexp_replace(regexp_replace(
      string_agg(piece."text" #>> '{}', ' ' ORDER BY piece."at"), '\s+', ' ', 'g'), '\s+([,.;:!?])', '\1', 'g')) AS "words"
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof("posts"."body" -> 'content') = 'array' THEN "posts"."body" -> 'content' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS block("node", "at")
    CROSS JOIN LATERAL jsonb_path_query(block."node", 'strict $.** ? (@.type == "text").text')
      WITH ORDINALITY AS piece("text", "at")
    WHERE block."node" ->> 'type' = 'paragraph'
    GROUP BY block."at"
  ) AS said
  WHERE said."words" <> ''
  ORDER BY said."at"
  LIMIT 1
), '');

UPDATE "posts" SET "links" = coalesce((
  SELECT jsonb_agg(DISTINCT link."href")
  FROM jsonb_path_query("posts"."body", 'strict $.** ? (@.type == "link").attrs.href') AS link("href")
), '[]'::jsonb), "listing_ids" = coalesce((
  SELECT jsonb_agg(DISTINCT card."id")
  FROM jsonb_path_query("posts"."body", 'strict $.** ? (@.type == "listingCard").attrs.listingId') AS card("id")
), '[]'::jsonb);

-- Every address a post has had, and the days it held each one, so its views
-- follow it to a new address. A view belongs to the post that held the address
-- that day. No first day means "for as long as anybody counted", and no last
-- day means nobody else has taken it. The last day is not included.
CREATE TABLE IF NOT EXISTS "post_addresses" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "post_id" varchar(36) NOT NULL REFERENCES "posts"("id") ON DELETE CASCADE,
  "slug" varchar(160) NOT NULL,
  "from_day" date,
  "until_day" date
);

-- Two posts can never hold one address at the same time.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_post_addresses_held"
  ON "post_addresses" ("workspace_id", "slug") WHERE "until_day" IS NULL;
CREATE INDEX IF NOT EXISTS "ix_post_addresses_post" ON "post_addresses" ("post_id");

-- Filled once, from today's posts and the forwards that lead to them.
INSERT INTO "post_addresses" ("id", "workspace_id", "post_id", "slug")
SELECT gen_random_uuid()::text, "workspace_id", "id", "slug" FROM "posts"
ON CONFLICT DO NOTHING;
INSERT INTO "post_addresses" ("id", "workspace_id", "post_id", "slug")
SELECT gen_random_uuid()::text, old."workspace_id", post."id", old."old_slug"
FROM "old_addresses" AS old
JOIN "posts" AS post ON post."workspace_id" = old."workspace_id" AND post."slug" = old."current_slug"
WHERE old."kind" = 'post'
ON CONFLICT DO NOTHING;

-- The post pinned first under one category. One pin for each category.
CREATE TABLE IF NOT EXISTS "post_category_pins" (
  "category_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "categories"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "post_id" varchar(36) NOT NULL REFERENCES "posts"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "ix_post_category_pins_post" ON "post_category_pins" ("post_id");

-- A site's own fields can belong to posts.
ALTER TABLE "directory_custom_sections" DROP CONSTRAINT IF EXISTS "directory_custom_sections_kind_check";
ALTER TABLE "directory_custom_sections" ADD CONSTRAINT "directory_custom_sections_kind_check"
  CHECK ("kind" IN ('listing', 'event', 'job', 'property', 'post'));

-- A renamed series or kind forwards from its old address. Comes after
-- 0183_cms_event_festivals.sql, which last wrote this check.
ALTER TABLE "old_addresses" DROP CONSTRAINT IF EXISTS "old_addresses_kind_check";
ALTER TABLE "old_addresses" ADD CONSTRAINT "old_addresses_kind_check"
  CHECK ("kind" IN ('listing', 'event', 'post', 'promotion', 'guide', 'job', 'property', 'category', 'festival', 'series', 'post-kind'));
