-- Whether the channel's YouTube page showed a Join button at its last read,
-- the one public sign of YouTube's Partner Program, for YT Channel Tracker's
-- "Monetized" row (workspace/docs/tools.md). Tyler, 29 Nov 2026: "yes add the
-- monetized row". Empty until a run reads the page.
ALTER TABLE "content_channel_tallies" ADD COLUMN "join_button" boolean;
