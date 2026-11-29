-- YT Channel Tracker reads a channel without a YouTube key, through yt-dlp
-- on the worker (workspace/docs/tools.md). Tyler, 29 Nov 2026: "i dont think
-- we need youtube key to scrape data, that should be an option", then "Exact
-- for newest 200" and "Key if saved, else scrape".

-- A keyless read waits for the worker: when it was asked for, what was
-- pasted (the channel's id is only known once the worker has read it, so a
-- pasted @handle waits with an empty channel_id), and why the last one
-- failed. exact_target is how many of the newest videos the run reads one by
-- one; exact_read_at is when one of them was last read, so the tallies take
-- turns. moved_to_id names the saved tally a pasted channel turned out to be.
ALTER TABLE "content_channel_tallies"
  ADD COLUMN "read_wanted_at" timestamp with time zone,
  ADD COLUMN "read_input" varchar(300),
  ADD COLUMN "read_error" text,
  ADD COLUMN "read_error_at" timestamp with time zone,
  ADD COLUMN "exact_target" integer DEFAULT 0 NOT NULL,
  ADD COLUMN "exact_read_at" timestamp with time zone,
  ADD COLUMN "moved_to_id" varchar(36);

-- Whether a run read with the key or without one. Every run before this one did with.
ALTER TABLE "content_channel_tally_runs"
  ADD COLUMN "read_by" varchar(10) DEFAULT 'key' NOT NULL;
ALTER TABLE "content_channel_tally_runs"
  ADD CONSTRAINT "content_channel_tally_runs_read_by_check" CHECK ("read_by" IN ('key', 'scrape'));

-- How much is known of each video: everything ('exact'), the quick read's
-- rounded numbers while it waits to be read in full ('waiting'), or the quick
-- read's alone, for older videos and any that could not be read ('rough').
ALTER TABLE "content_channel_tally_videos"
  ADD COLUMN "detail" varchar(10) DEFAULT 'exact' NOT NULL;
ALTER TABLE "content_channel_tally_videos"
  ADD CONSTRAINT "content_channel_tally_videos_detail_check" CHECK ("detail" IN ('exact', 'waiting', 'rough'));

-- The worker looks for queued reads and waiting videos on every pass.
CREATE INDEX "content_channel_tallies_read_wanted_idx" ON "content_channel_tallies" ("read_wanted_at") WHERE "read_wanted_at" IS NOT NULL;
CREATE INDEX "content_channel_tally_videos_waiting_idx" ON "content_channel_tally_videos" ("tally_id", "posted_at") WHERE "detail" = 'waiting';
