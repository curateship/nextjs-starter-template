-- How far a read without a key has got, out of 100, so a new channel's first
-- read shows a bar that fills up (workspace/docs/tools.md; Tyler, 29 Nov 2026:
-- "instead of the circle loading, can you add a bar that fills up so we can
-- know the progression"). 0 while waiting for the worker; back to 0 once the
-- run is written or the read fails.
ALTER TABLE "content_channel_tallies" ADD COLUMN IF NOT EXISTS "read_progress" integer NOT NULL DEFAULT 0;
