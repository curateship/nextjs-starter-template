-- Repeat activities (Travel features 9, stage 2; Tyler, 27 Dec 2026: "that card
-- is on every day col. This is basically a repeat activity card"). One row for
-- each repeat, never a card a day, so a daily repeat on a trip of 105 days is
-- one row and takes none of the trip's 500 activities. The columns are all the
-- task's later parts need too, so none of them changes these tables.
CREATE TABLE IF NOT EXISTS "travel_repeats" (
  "id" varchar(36) PRIMARY KEY,
  "trip_id" varchar(36) NOT NULL REFERENCES "travel_trips"("id") ON DELETE CASCADE,
  -- "From this day on" splits a repeat in two, and both halves have the same one.
  "series_id" varchar(36) NOT NULL,
  "title" text NOT NULL,
  "type_id" varchar(36) REFERENCES "travel_activity_types"("id") ON DELETE SET NULL,
  -- Which days and at what times, checked by repeatRuleSchema in src/lib/travel/repeat-rules.ts.
  "rule" jsonb NOT NULL,
  "place" jsonb,
  "opening_hours" jsonb,
  "website" text,
  "menu_url" text,
  "phone" varchar(40),
  "notes" text NOT NULL DEFAULT '',
  "cost_cents" bigint,
  -- The cost is for the whole repeat, such as a gym pass, and not for each day.
  "cost_once" boolean NOT NULL DEFAULT false,
  "rating" smallint,
  "go_again" boolean NOT NULL DEFAULT false,
  "photo_url" text,
  "photo_credit" jsonb,
  -- One of the colours a type can have, or null for its type's.
  "color" varchar(16),
  "skip_holidays" boolean NOT NULL DEFAULT true,
  "skip_flights" boolean NOT NULL DEFAULT true,
  "skip_closed" boolean NOT NULL DEFAULT true,
  "skip_rain" boolean NOT NULL DEFAULT false,
  -- Only on days spent near here: {"name", "lat", "lng"}.
  "only_city" jsonb,
  "on_phone" boolean NOT NULL DEFAULT true,
  "in_bar" boolean NOT NULL DEFAULT true,
  "book_over" boolean NOT NULL DEFAULT false,
  "locked" boolean NOT NULL DEFAULT false,
  -- The days it was switched off, as [{"from", "to"}] by day number. A null "to" is off since then.
  "off_days" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "deleted_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);
CREATE INDEX IF NOT EXISTS "ix_travel_repeats_trip" ON "travel_repeats" ("trip_id");

-- One row where a day differs from its repeat, by the day's number. The slot is
-- the fixed number of one of the repeat's times, so moving 1:00 PM to 2:00 PM
-- for every day keeps every Done tick.
CREATE TABLE IF NOT EXISTS "travel_repeat_days" (
  "repeat_id" varchar(36) NOT NULL REFERENCES "travel_repeats"("id") ON DELETE CASCADE,
  "day" smallint NOT NULL,
  "slot" smallint NOT NULL,
  -- Put there by hand, for a repeat of so many times a week.
  "added" boolean NOT NULL DEFAULT false,
  -- Shown although the rule or a skip leaves the day out.
  "shown" boolean NOT NULL DEFAULT false,
  -- Why the day has none: "hand", "rain", or "card" once it is a card of its own.
  "skip" varchar(8),
  -- The chance of rain it was skipped for.
  "rain" smallint,
  -- {"startTime", "durationMinutes"} of this day alone, or null to follow the repeat.
  "own_time" jsonb,
  "done" boolean NOT NULL DEFAULT false,
  "notes" text NOT NULL DEFAULT '',
  -- The ticked lines of the repeat's checklist on this day.
  "ticks" jsonb,
  -- The overlap the person said is fine, with the times as they were.
  "overlap_ok" jsonb,
  "updated_at" timestamp with time zone NOT NULL,
  PRIMARY KEY ("repeat_id", "day", "slot")
);

-- A repeat has photos of its own, in the activities' table: each is on one or the other.
ALTER TABLE "travel_activity_photos" ALTER COLUMN "activity_id" DROP NOT NULL;
ALTER TABLE "travel_activity_photos" ADD COLUMN IF NOT EXISTS "repeat_id" varchar(36) REFERENCES "travel_repeats"("id") ON DELETE CASCADE;
ALTER TABLE "travel_activity_photos" DROP CONSTRAINT IF EXISTS "travel_activity_photos_one_owner";
ALTER TABLE "travel_activity_photos" ADD CONSTRAINT "travel_activity_photos_one_owner" CHECK (num_nonnulls("activity_id", "repeat_id") = 1);
CREATE INDEX IF NOT EXISTS "ix_travel_activity_photos_repeat" ON "travel_activity_photos" ("repeat_id", "position");

-- Whether the phone calendar has the trip's repeats at all, in Add to phone calendar.
ALTER TABLE "travel_trips" ADD COLUMN IF NOT EXISTS "repeats_on_phone" boolean NOT NULL DEFAULT true;
