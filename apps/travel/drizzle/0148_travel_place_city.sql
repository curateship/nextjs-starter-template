-- The city a place is in, on an activity and on a saved place (Travel features
-- 11, part 2). It is a record of its own rather than part of "place", because a
-- place with no address still needs one. "city_country" is its country as two
-- letters, and "city_for" the address the city was read from, so a changed
-- address is read again and one that names no city isn't. "city_by_hand" is a
-- city typed by hand, which is never read over. All four are empty for the places
-- there are now; the Trips dashboard fills them once, after it has loaded.
ALTER TABLE "travel_activities" ADD COLUMN IF NOT EXISTS "city" text;
ALTER TABLE "travel_activities" ADD COLUMN IF NOT EXISTS "city_country" varchar(2);
ALTER TABLE "travel_activities" ADD COLUMN IF NOT EXISTS "city_for" text;
ALTER TABLE "travel_activities" ADD COLUMN IF NOT EXISTS "city_by_hand" boolean NOT NULL DEFAULT false;
ALTER TABLE "travel_saved_places" ADD COLUMN IF NOT EXISTS "city" text;
ALTER TABLE "travel_saved_places" ADD COLUMN IF NOT EXISTS "city_country" varchar(2);
ALTER TABLE "travel_saved_places" ADD COLUMN IF NOT EXISTS "city_for" text;
ALTER TABLE "travel_saved_places" ADD COLUMN IF NOT EXISTS "city_by_hand" boolean NOT NULL DEFAULT false;
