-- A post's views, one reading a day (workspace/docs/post-views-over-time.md;
-- workspace/tasks/Features/01-content-features.md, Part 2). Every network
-- read overwrites a post's views, so until now there was no history.
--
-- network: youtube, instagram, tiktok, threads or x. post_id: the post's row
-- in that network's own table (promo_youtube_posts, promo_app_posts or
-- promo_x_posts). day: the UTC day it was read. A second read the same day
-- replaces the first, so each day keeps its last.
CREATE TABLE IF NOT EXISTS "content_post_view_days" (
  "network" varchar(20) NOT NULL,
  "post_id" varchar(36) NOT NULL,
  "day" date NOT NULL,
  "views" integer NOT NULL,
  "read_at" timestamp with time zone NOT NULL,
  PRIMARY KEY ("network", "post_id", "day")
);
