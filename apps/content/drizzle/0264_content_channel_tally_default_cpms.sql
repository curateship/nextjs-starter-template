-- YT Channel Tracker's CPMs start filled in: $4 for long videos and live
-- streams, $0.05 for Shorts (workspace/docs/tools.md). Tyler, 29 Nov 2026, of
-- the boxes' grey 4 and 0.05: "those should be the default filled in". Kept in
-- step with DEFAULT_LONG_CPM and DEFAULT_SHORTS_CPM in
-- src/lib/content-app/channel-tracker/tally.ts.
ALTER TABLE "content_channel_tallies" ALTER COLUMN "long_cpm" SET DEFAULT 4;
ALTER TABLE "content_channel_tallies" ALTER COLUMN "shorts_cpm" SET DEFAULT 0.05;

-- Tallies whose boxes were never filled get the same: every one with neither
-- CPM, which includes the followed creators 0262 turned into tallies. A tally
-- with one CPM typed was filled in on purpose and is left as it is.
UPDATE "content_channel_tallies"
SET "long_cpm" = 4, "shorts_cpm" = 0.05
WHERE "long_cpm" IS NULL AND "shorts_cpm" IS NULL;
