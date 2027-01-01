-- A lead changed right in the table (task "Polish/01", part 61; Tyler,
-- 31 Dec 2026: "All table col must be editable to change its value").
--
-- The member's own name for a lead and their own score. They are on the card
-- and on the chat, because some leads have only one of the two. The app's
-- name and the AI's score stay beside them, never written over: the phone
-- finds a chat by the app's name, and the AI learns from its own score.
ALTER TABLE "date_profiles"
  ADD COLUMN "own_name" varchar(120) NOT NULL DEFAULT '',
  ADD COLUMN "own_score" integer;

-- Who marked a chat as over: "member", or null for the AI. And a yes to a
-- date the member set by hand, with none read in the chat, which moves nobody
-- to another app.
ALTER TABLE "date_matches"
  ADD COLUMN "own_name" varchar(120) NOT NULL DEFAULT '',
  ADD COLUMN "own_score" integer,
  ADD COLUMN "ended_by" varchar(10),
  ADD COLUMN "yes_by_hand" boolean NOT NULL DEFAULT false;
