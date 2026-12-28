-- The activity types left out of a trip's phone calendar (Travel features 9,
-- part 145). It holds the ones that are off, so a type made later is in it from
-- the start. The phone reads the calendar with nobody signed in, so the choice
-- is the trip's own. "none" stands for an activity with no type and goes with
-- the person's Other type.
ALTER TABLE "travel_trips" ADD COLUMN IF NOT EXISTS "phone_types_off" jsonb NOT NULL DEFAULT '[]'::jsonb;
