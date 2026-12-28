-- A start time after midnight that belongs to the night before (Travel
-- features 9, part 77): "24:30" on Day 8 is half past midnight at Day 8's foot,
-- and is on Day 9's date in the phone calendar. "00:30" is still the top of its
-- own day, so no card made before this moves. CARD_TIME_PATTERN in
-- src/lib/travel/rules.ts is the same rule; change the two together.
ALTER TABLE "travel_activities" DROP CONSTRAINT IF EXISTS "travel_activities_start_time";
ALTER TABLE "travel_activities" ADD CONSTRAINT "travel_activities_start_time" CHECK ("start_time" IS NULL OR "start_time" ~ '^[0-2][0-9]:[0-5][0-9]$');
