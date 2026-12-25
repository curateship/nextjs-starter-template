-- Seven date and swiping features (task "features/14"; Tyler, 25 Dec 2026).
--
-- Parts 2 to 4: an offer is a list of days, each the evening, the afternoon or
-- the whole day, with a time or none. The draft keeps what it offers, and the
-- message it becomes takes it along. When they can't make the day agreed, two
-- rounds of other days are offered at most: `other_day_offered_at` is empty
-- again each time they say so, and the count stays until a new yes. What they
-- picked is kept with their line, for the window where the member sets the time.
ALTER TABLE "date_matches"
  ADD COLUMN "draft_slots" jsonb,
  ADD COLUMN "other_day_offered_at" timestamp with time zone,
  ADD COLUMN "other_day_rounds" integer NOT NULL DEFAULT 0,
  ADD COLUMN "date_pick" jsonb;

ALTER TABLE "date_messages"
  ADD COLUMN "slots" jsonb;

-- Part 5: the member swiped this person on this app before. The card it was,
-- what came of it, and when.
ALTER TABLE "date_profiles"
  ADD COLUMN "swiped_before_id" varchar(36) REFERENCES "date_profiles"("id") ON DELETE SET NULL,
  ADD COLUMN "swiped_before" varchar(10),
  ADD COLUMN "swiped_before_at" timestamp with time zone;
