-- YT Channel Tracker, the first tool of the Tools block (workspace/docs/tools.md).
-- Tyler, 28 Nov 2026: "The first tool is that I want to enter a youtube url or
-- username and the tool can tally how many videos are in long form and how many
-- short form ... and results can be saved."

-- content_channel_tallies: one channel tallied by one person. A tally shows
-- before it is kept: saved_at stays empty until Save, and an unsaved one is
-- deleted when the person tallies another or a day has passed.
CREATE TABLE IF NOT EXISTS "content_channel_tallies" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "owner_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  -- The project it is filed under, or none. Deleting the project keeps the tally.
  "project_id" varchar(36) REFERENCES "promo_projects"("id") ON DELETE SET NULL,
  "channel_id" varchar(40) NOT NULL,
  "handle" varchar(100),
  "title" varchar(200) NOT NULL,
  "avatar_url" text,
  "subscribers" bigint,
  -- How many videos YouTube says the channel has, which can be more than were counted.
  "channel_videos" integer,
  -- Dollars per 1,000 views, typed on the tally; empty until typed.
  "long_cpm" double precision,
  "shorts_cpm" double precision,
  -- How much of a long video a viewer watches, out of 100 (Tyler's own video: about 5).
  "watched_out_of_100" integer NOT NULL DEFAULT 5,
  "is_sample" boolean NOT NULL DEFAULT false,
  "saved_at" timestamp with time zone,
  "last_run_at" timestamp with time zone NOT NULL,
  -- Set while the weekly run reads the channel, so two ticks never read it twice.
  "running_since" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);
CREATE INDEX IF NOT EXISTS "content_channel_tallies_owner_idx" ON "content_channel_tallies" ("owner_id");
CREATE INDEX IF NOT EXISTS "content_channel_tallies_due_idx" ON "content_channel_tallies" ("last_run_at") WHERE "saved_at" IS NOT NULL AND "is_sample" = false;

-- content_channel_tally_runs: what each run counted, every run kept (Tyler:
-- "Every run"), so any two can be compared.
CREATE TABLE IF NOT EXISTS "content_channel_tally_runs" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "tally_id" varchar(36) NOT NULL REFERENCES "content_channel_tallies"("id") ON DELETE CASCADE,
  "ran_at" timestamp with time zone NOT NULL,
  "subscribers" bigint,
  -- Each kind's videos and views: {"long":{"videos":0,"views":0},"short":{...},"stream":{...}}.
  "totals" jsonb NOT NULL,
  "counted" integer NOT NULL,
  -- True when the channel has more videos than one tally reads, and only the newest were counted.
  "capped" boolean NOT NULL DEFAULT false,
  -- "lists": split by YouTube's own Shorts and live lists; "length": 3 minutes or less is a Short.
  "split" varchar(10) NOT NULL,
  "units" integer NOT NULL
);
CREATE INDEX IF NOT EXISTS "content_channel_tally_runs_tally_idx" ON "content_channel_tally_runs" ("tally_id", "ran_at");

-- content_channel_tally_videos: the channel's videos as the newest run read
-- them. Each run replaces them; older runs keep their totals only.
CREATE TABLE IF NOT EXISTS "content_channel_tally_videos" (
  "tally_id" varchar(36) NOT NULL REFERENCES "content_channel_tallies"("id") ON DELETE CASCADE,
  "video_id" varchar(20) NOT NULL,
  "title" text NOT NULL,
  "thumbnail_url" text,
  -- "long", "short" or "stream".
  "kind" varchar(10) NOT NULL,
  "duration_seconds" integer NOT NULL,
  "views" bigint NOT NULL,
  "likes" bigint,
  "comments" bigint,
  "posted_at" timestamp with time zone NOT NULL,
  PRIMARY KEY ("tally_id", "video_id")
);

-- content_channel_sample_made: the sample tally is made once per person, the
-- first time the tracker's list is read, and never again once deleted.
CREATE TABLE IF NOT EXISTS "content_channel_sample_made" (
  "owner_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "made_at" timestamp with time zone NOT NULL
);
