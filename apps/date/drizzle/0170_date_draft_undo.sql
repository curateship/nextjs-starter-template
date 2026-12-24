-- Undo for a draft that went (task "features/11", part 22; Tyler, 24 Dec
-- 2026). A chat keeps the last draft Dismiss, Draft or a tone took away, until
-- they write again or something is sent. One brought back waits for the
-- member's Send, whatever automate says.
ALTER TABLE "date_matches"
  ADD COLUMN "draft_waits" boolean NOT NULL DEFAULT false,
  ADD COLUMN "draft_before" jsonb;
