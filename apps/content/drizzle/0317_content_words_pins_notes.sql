-- Words to avoid, pins and notes (workspace/docs/words-to-avoid.md,
-- workspace/docs/tools.md; task
-- workspace/tasks/Features/14-words-to-avoid-pins-notes-and-cover-music.md).
-- Tyler, 19 Dec 2026: "In research tables. Add Pin function in right click to
-- pin items to the tip", and "Add a new block for the right panel called
-- "Notes" so I can write notes for the channel".

-- The words marked in a video's subtitles, description, name and text clips.
-- NULL until somebody saves a list; the starting list applies until then.
ALTER TABLE "video_settings" ADD COLUMN IF NOT EXISTS "words_to_avoid" jsonb;

-- A tracked channel's or account's pin, and the notes typed about it. A run
-- writes neither.
ALTER TABLE "content_channel_tallies" ADD COLUMN IF NOT EXISTS "pinned_at" timestamp with time zone;
ALTER TABLE "content_channel_tallies" ADD COLUMN IF NOT EXISTS "notes" text NOT NULL DEFAULT '';
ALTER TABLE "content_ig_tallies" ADD COLUMN IF NOT EXISTS "pinned_at" timestamp with time zone;
ALTER TABLE "content_ig_tallies" ADD COLUMN IF NOT EXISTS "notes" text NOT NULL DEFAULT '';

-- A YouTube video's pin has a row of its own, because a run deletes and writes
-- again every row of content_channel_tally_videos. It also comes back when one
-- run misses the video.
CREATE TABLE IF NOT EXISTS "content_channel_tally_pins" (
  "tally_id" varchar(36) NOT NULL REFERENCES "content_channel_tallies"("id") ON DELETE CASCADE,
  "video_id" varchar(20) NOT NULL,
  "pinned_at" timestamp with time zone NOT NULL,
  PRIMARY KEY ("tally_id", "video_id")
);

-- A post's pin, put there by the person tracking the account. Not "pinned",
-- which says the post is pinned on its owner's own profile.
ALTER TABLE "content_ig_tally_posts" ADD COLUMN IF NOT EXISTS "kept_on_top_at" timestamp with time zone;
