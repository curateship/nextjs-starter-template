-- IG Account Tracker, the third tool of the Tools block
-- (workspace/docs/ig-account-tracker.md). Tyler, 1 Dec 2026: "I want to same
-- channel tracker for youtube but for IG. Obviously IG does have not CPM so we
-- can remove that". YT Channel Tracker's tables carry CPMs, the Join button
-- and the month finder, none of which Instagram has, so these are new.

-- content_ig_tallies: one Instagram account tallied by one person. As a YT
-- tally, it shows before it is kept: saved_at stays empty until Save.
CREATE TABLE IF NOT EXISTS "content_ig_tallies" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "owner_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  -- The project it is filed under, or none. Deleting the project keeps the tally.
  "project_id" varchar(36) REFERENCES "promo_projects"("id") ON DELETE SET NULL,
  -- The @handle, lower case, without the @.
  "handle" varchar(30) NOT NULL,
  -- Instagram's own number for the account, once a read has found it.
  "user_pk" varchar(40),
  "name" varchar(200) NOT NULL DEFAULT '',
  "avatar_url" text,
  "bio" text NOT NULL DEFAULT '',
  "link" text NOT NULL DEFAULT '',
  "category" varchar(200) NOT NULL DEFAULT '',
  "followers" bigint,
  "following" bigint,
  -- How many posts Instagram says the account has, which the filling-in reads up to.
  "media_count" integer,
  "is_private" boolean NOT NULL DEFAULT false,
  "is_sample" boolean NOT NULL DEFAULT false,
  "saved_at" timestamp with time zone,
  -- The Daily check switch (Part 16): the newest posts are read every day, not every week.
  "daily_check" boolean NOT NULL DEFAULT false,
  -- Any run's end, and the last weekly run's.
  "last_run_at" timestamp with time zone,
  "weekly_run_at" timestamp with time zone,
  -- Reading the older posts over several days (Part 3): where the last page
  -- ended, and true once the oldest post is read.
  "fill_cursor" text,
  "fill_done" boolean NOT NULL DEFAULT false,
  -- The read waiting on, or running in, a reading account's browser, and what it is.
  "read_job_id" varchar(36),
  "read_kind" varchar(10),
  "read_error" text,
  "read_error_at" timestamp with time zone,
  -- The tick leaves the tally alone until then: an hour after a read failed, a
  -- week after Instagram said there is no such account or it is private. A
  -- press of Run again reads at once.
  "read_wait_until" timestamp with time zone,
  -- What Formats it repeats found (Part 30), and when.
  "formats" jsonb,
  "formats_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "content_ig_tallies_read_kind_check" CHECK ("read_kind" IS NULL OR "read_kind" IN ('first', 'again', 'weekly', 'daily', 'fill'))
);
CREATE INDEX IF NOT EXISTS "content_ig_tallies_owner_idx" ON "content_ig_tallies" ("owner_id");

-- content_ig_tally_runs: what each run counted, every run kept. Followers and
-- the profile's words are kept per run, for Follower growth (Part 10) and Bio
-- and link changes (Part 21).
CREATE TABLE IF NOT EXISTS "content_ig_tally_runs" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "tally_id" varchar(36) NOT NULL REFERENCES "content_ig_tallies"("id") ON DELETE CASCADE,
  "ran_at" timestamp with time zone NOT NULL,
  "kind" varchar(10) NOT NULL,
  "followers" bigint,
  "following" bigint,
  "media_count" integer,
  -- Each kind's posts, plays, likes and comments: {"reel":{...},"carousel":{...},"photo":{...}}.
  "totals" jsonb NOT NULL,
  -- {"name":"","bio":"","link":"","category":""} as the run read them.
  "profile" jsonb NOT NULL,
  "posts_read" integer NOT NULL DEFAULT 0,
  CONSTRAINT "content_ig_tally_runs_kind_check" CHECK ("kind" IN ('first', 'again', 'weekly', 'daily'))
);
CREATE INDEX IF NOT EXISTS "content_ig_tally_runs_tally_idx" ON "content_ig_tally_runs" ("tally_id", "ran_at");

-- content_ig_tally_posts: every post the tracker has read of the account. A
-- post's numbers are those of its last read (read_at); older posts keep theirs.
CREATE TABLE IF NOT EXISTS "content_ig_tally_posts" (
  "tally_id" varchar(36) NOT NULL REFERENCES "content_ig_tallies"("id") ON DELETE CASCADE,
  "code" varchar(20) NOT NULL,
  "kind" varchar(10) NOT NULL,
  "caption" text NOT NULL DEFAULT '',
  "thumbnail_url" text,
  "slides" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- Instagram hides counts on some posts, and carousels and photos have no plays.
  "plays" bigint,
  "likes" bigint,
  "comments" bigint,
  "posted_at" timestamp with time zone NOT NULL,
  "duration_seconds" integer NOT NULL DEFAULT 0,
  "sound_id" varchar(64),
  "sound_name" text,
  "sound_artist" text,
  "sound_original" boolean NOT NULL DEFAULT false,
  -- Pinned to the top of the profile (Part 17).
  "pinned" boolean NOT NULL DEFAULT false,
  -- Marked "Paid partnership", the brands named on it, and the accounts it was posted with (Part 13).
  "paid" boolean NOT NULL DEFAULT false,
  "sponsors" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "coauthors" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "read_at" timestamp with time zone NOT NULL,
  -- Set once the bell has named it as a new outlier (Part 26), so it is named once.
  "outlier_rung_at" timestamp with time zone,
  PRIMARY KEY ("tally_id", "code"),
  CONSTRAINT "content_ig_tally_posts_kind_check" CHECK ("kind" IN ('reel', 'carousel', 'photo'))
);
CREATE INDEX IF NOT EXISTS "content_ig_tally_posts_posted_idx" ON "content_ig_tally_posts" ("tally_id", "posted_at");

-- content_ig_tally_post_plays: a post's numbers at each run that read it
-- (Part 22), so its panel shows how its plays grew week by week.
CREATE TABLE IF NOT EXISTS "content_ig_tally_post_plays" (
  "run_id" varchar(36) NOT NULL REFERENCES "content_ig_tally_runs"("id") ON DELETE CASCADE,
  "tally_id" varchar(36) NOT NULL REFERENCES "content_ig_tallies"("id") ON DELETE CASCADE,
  "code" varchar(20) NOT NULL,
  "plays" bigint,
  "likes" bigint,
  "comments" bigint,
  "read_at" timestamp with time zone NOT NULL,
  PRIMARY KEY ("run_id", "code")
);
CREATE INDEX IF NOT EXISTS "content_ig_tally_post_plays_post_idx" ON "content_ig_tally_post_plays" ("tally_id", "code");

-- content_ig_tally_sample_made: the sample tally is made once per person, the
-- first time the tracker's list is read, and never again once deleted.
CREATE TABLE IF NOT EXISTS "content_ig_tally_sample_made" (
  "owner_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "made_at" timestamp with time zone NOT NULL
);

-- The tracker's own daily number (Part 4; Tyler, 1 Dec 2026: "Tracker gets its
-- own number"). It comes out of a reading account's day, not on top of it, so
-- Instagram never sees one account read more than its posts a day; IG Research
-- reads from what is left. tracker_views counts the tracker's posts on the
-- same day as views, which counts every post.
ALTER TABLE "content_ig_settings" ADD COLUMN IF NOT EXISTS "tracker_posts_per_day" integer NOT NULL DEFAULT 100;
ALTER TABLE "content_ig_readers" ADD COLUMN IF NOT EXISTS "tracker_views" integer NOT NULL DEFAULT 0;
