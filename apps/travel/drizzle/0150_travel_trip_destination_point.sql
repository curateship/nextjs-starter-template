-- Where a trip's destination is on the map, for the pins of the Trips map (the
-- performance audit of 31 Dec 2026). The map asked the place search about
-- every trip each time the server had started, since the answers were only in
-- its memory. Beside the point is the destination it was looked up for, as
-- `destination_country_for` is for the country, so a changed destination is
-- looked up again and one that can't be found isn't. All three are empty for
-- every trip made so far; the Trips map fills them the first time it opens.
ALTER TABLE "travel_trips" ADD COLUMN IF NOT EXISTS "destination_lat" double precision;
ALTER TABLE "travel_trips" ADD COLUMN IF NOT EXISTS "destination_lng" double precision;
ALTER TABLE "travel_trips" ADD COLUMN IF NOT EXISTS "destination_point_for" text;
