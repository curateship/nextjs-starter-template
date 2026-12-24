-- The brief before a date is written again on the day (part 4). The day it was
-- written again for, and why the last try failed, in words. The old lines
-- stay when it does.
ALTER TABLE "date_matches"
  ADD COLUMN "brief_day" varchar(10) NOT NULL DEFAULT '',
  ADD COLUMN "brief_error" text NOT NULL DEFAULT '';
