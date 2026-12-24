-- The draft that confirms a date (part 3; Tyler, 24 Dec 2026: "The morning of
-- the date"). The day of the date it was written for, on the phone's clock:
-- one per day, and a date moved to another day gets a new one.
ALTER TABLE "date_matches"
  ADD COLUMN "confirm_day" varchar(10) NOT NULL DEFAULT '';
