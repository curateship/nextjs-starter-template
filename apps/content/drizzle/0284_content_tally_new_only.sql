-- Run again's two choices on a YT Channel Tracker tally (workspace/docs/tools.md,
-- "Run again"; workspace/tasks/Misc/misc-4.md). True while a read without a key
-- waits to get the channel's new videos only: it stops listing each tab at the
-- first video the tally already has. False for Refresh everything, the weekly
-- run and a first read, which list every video as before.
ALTER TABLE "content_channel_tallies" ADD COLUMN IF NOT EXISTS "read_new_only" boolean NOT NULL DEFAULT false;
