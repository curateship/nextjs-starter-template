-- Where each person left each video's timeline, kept on the server so another
-- computer opens it the same way (workspace/docs/remembered-view.md, polish
-- batch 2): the zoom, the scroll, the clips picked, the playhead and the Media
-- panel's Show row, as the browser keeps them. "person" names a signed-in
-- person or a guest, as video_project_last_videos does.

CREATE TABLE IF NOT EXISTS "video_editor_views" (
  "person" varchar(48) NOT NULL,
  "video_id" varchar(36) NOT NULL REFERENCES "video_project_videos"("id") ON DELETE CASCADE,
  "view" jsonb NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  PRIMARY KEY ("person", "video_id")
);

CREATE INDEX IF NOT EXISTS "video_editor_views_video_idx" ON "video_editor_views" ("video_id");
