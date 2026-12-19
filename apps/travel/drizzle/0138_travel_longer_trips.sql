-- A trip can be up to 365 days long, where it was 60 (Tyler, 19 Dec 2026: "why
-- is there a limit to the end date"), and so can a stay's nights. Every trip
-- and stay already saved fits. The number is MAX_TRIP_DAYS in
-- src/lib/travel/rules.ts; change the two together.
ALTER TABLE "travel_trips" DROP CONSTRAINT IF EXISTS "travel_trips_days";
ALTER TABLE "travel_trips" ADD CONSTRAINT "travel_trips_days" CHECK ("days" BETWEEN 1 AND 365);
ALTER TABLE "travel_activities" DROP CONSTRAINT IF EXISTS "travel_activities_nights";
ALTER TABLE "travel_activities" ADD CONSTRAINT "travel_activities_nights" CHECK ("nights" IS NULL OR "nights" BETWEEN 1 AND 365);
