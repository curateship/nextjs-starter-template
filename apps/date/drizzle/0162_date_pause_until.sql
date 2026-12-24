-- Pause until a day (part 23): the day, such as "2099-01-05", on whose first
-- minute by the phone's clock the pause ends by itself. Empty is until Resume.
ALTER TABLE "date_accounts"
  ADD COLUMN "paused_until" varchar(10) NOT NULL DEFAULT '';
ALTER TABLE "date_members"
  ADD COLUMN "paused_until" varchar(10) NOT NULL DEFAULT '';
