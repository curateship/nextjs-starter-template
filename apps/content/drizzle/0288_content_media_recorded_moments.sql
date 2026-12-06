-- A file whose camera wrote only a UTC time, such as a DJI drone's, keeps
-- that moment, so the Media panel's list shows the day it was where the
-- viewer is: 8pm on Dec 4 in Toronto is already Dec 5 in UTC
-- (workspace/docs/media-panel.md, "List or grid"). A row now holds either
-- `recorded_on` (a day the camera wrote in local time) or `recorded_at`.
-- Every row read before this kept a UTC day as `recorded_on`, so they all go
-- and the worker reads the files again; the table is from 5 Dec 2026 and
-- held 10 rows on live.

ALTER TABLE "video_media_recorded_dates" ADD COLUMN IF NOT EXISTS "recorded_at" timestamptz;

DELETE FROM "video_media_recorded_dates";
