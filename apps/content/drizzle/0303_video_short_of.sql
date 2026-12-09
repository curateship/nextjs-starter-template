-- Make a Short (workspace/docs/shorts-from-a-walk.md, Features/08 Part 1):
-- a Short remembers the long video it was cut from, so its YouTube upload
-- can point back to it (Part 4) and the next Short is numbered after it.
-- Deleting the long video keeps the Short, which then points nowhere.
ALTER TABLE "video_project_videos" ADD COLUMN IF NOT EXISTS "short_of" varchar(36)
  REFERENCES "video_project_videos"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "ix_video_project_videos_short_of" ON "video_project_videos" ("short_of") WHERE "short_of" IS NOT NULL;
