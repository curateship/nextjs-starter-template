-- More Threads post types (workspace/docs/threads/threads-on-phones.md;
-- workspace/tasks/Features/01-content-features.md, Part 10). A post of words
-- only is `media_kind` 'text' with no file; a thread of several posts is
-- 'thread', its posts in order here, the first also in `caption`. Every
-- other post keeps [].
ALTER TABLE "promo_app_posts" ADD COLUMN IF NOT EXISTS "thread_posts" jsonb NOT NULL DEFAULT '[]'::jsonb;
