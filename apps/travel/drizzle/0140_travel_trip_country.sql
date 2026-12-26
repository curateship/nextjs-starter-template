-- The country a trip's destination is in, as two letters, for the flag on the
-- Trips table and its countries (Travel features 8, part 1). Beside it is the
-- destination it was looked up for, so a changed destination is looked up
-- again and one that can't be found isn't. Both are empty for every trip made
-- so far; the Trips dashboard fills them once, after it has loaded.
ALTER TABLE "travel_trips" ADD COLUMN IF NOT EXISTS "destination_country" varchar(2);
ALTER TABLE "travel_trips" ADD COLUMN IF NOT EXISTS "destination_country_for" text;
