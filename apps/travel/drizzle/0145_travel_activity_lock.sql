-- Lock a card's time, and say an overlap is fine (Travel features 9, parts 61
-- and 62). A repeat has both already, from 0144.
ALTER TABLE "travel_activities" ADD COLUMN IF NOT EXISTS "locked" boolean NOT NULL DEFAULT false;
-- {"with", "mine", "theirs"}: the card it overlaps, and both times as they were. Once either changes, the warning is back.
ALTER TABLE "travel_activities" ADD COLUMN IF NOT EXISTS "overlap_ok" jsonb;
