-- Two swiping windows (part 22; Tyler, 24 Dec 2026: "Same two every day"). The
-- second window's own "started or held today", as "schedule_day" is the
-- first's.
ALTER TABLE "date_accounts"
  ADD COLUMN "schedule_day_2" varchar(10) NOT NULL DEFAULT '';
