-- Which video a project's file was added from, so the Media panel's "This
-- video only" can show one video's files rather than the whole project's
-- (workspace/docs/media-panel.md, "Which files show"). One row per video and
-- file: a file added again from another video gets a second row. Files on a
-- video's timeline show there too, read from the timeline, so they need none.

CREATE TABLE IF NOT EXISTS "video_media_video_origins" (
  "video_id" varchar(36) NOT NULL REFERENCES "video_project_videos" ("id") ON DELETE CASCADE,
  "media_id" varchar(36) NOT NULL REFERENCES "media" ("id") ON DELETE CASCADE,
  "created_at" timestamptz NOT NULL,
  PRIMARY KEY ("video_id", "media_id")
);

CREATE INDEX IF NOT EXISTS "ix_video_media_video_origins_media_id"
  ON "video_media_video_origins" ("media_id");
