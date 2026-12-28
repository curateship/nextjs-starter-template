-- The hours of a day a trip plans in, which the Board lists as half-hour times
-- (Travel features 9, parts 1 and 2; Tyler, 27 Dec 2026: "Set activities
-- available time ... like from 8am - 8pm"). One checked value holds the first
-- and last time, the weekend's own (part 75), the minutes from one time to the
-- next (part 78) and the minutes kept between activities (part 79), so those
-- parts need no migration. Every trip, the ones already made too, starts at
-- 8:00 AM to 8:00 PM. DEFAULT_TRIP_HOURS in src/lib/travel/rules.ts is the same
-- value; change the two together.
ALTER TABLE "travel_trips" ADD COLUMN IF NOT EXISTS "hours" jsonb NOT NULL DEFAULT '{"from":"08:00","to":"20:00","weekend":null,"step":30,"gap":0}'::jsonb;
