-- The day each library file was filmed, taken or recorded, read by the worker
-- out of the file itself, for the Media panel's list view
-- (workspace/docs/media-panel.md, "List or grid"). One row per file once it
-- has been read: a null day means the file says nothing, such as a screenshot
-- or a downloaded video, and the list shows the day it was added instead. A
-- file with no row has not been read yet.

CREATE TABLE IF NOT EXISTS "video_media_recorded_dates" (
  "media_id" varchar(36) PRIMARY KEY REFERENCES "media" ("id") ON DELETE CASCADE,
  "recorded_on" date,
  "read_at" timestamptz NOT NULL
);
