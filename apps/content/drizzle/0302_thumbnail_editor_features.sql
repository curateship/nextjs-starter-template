-- The Thumbnail editor's features of 9 Dec 2026 (thumbnails.md,
-- workspace/tasks/Features/07-thumbnail-editor-features.md).

-- Versions belong to one video (Tyler: "Every thumbnail versions should only
-- be attached to its video"). A thumbnail for no video keeps the versions
-- made from it, by an AI press or a copy, through the first thumbnail of its
-- group. It holds an id and no foreign key: when that first one is deleted,
-- the rest still share it, so they stay together.
ALTER TABLE "video_thumbnails" ADD COLUMN IF NOT EXISTS "source_thumbnail_id" varchar(36);
CREATE INDEX IF NOT EXISTS "ix_video_thumbnails_source" ON "video_thumbnails" ("source_thumbnail_id");

-- A template kept to one project (Tyler: everyone on the site to start with,
-- with a tick for "Only this project"). None means everyone on the site.
ALTER TABLE "video_thumbnail_templates" ADD COLUMN IF NOT EXISTS "project_id" varchar(36)
  REFERENCES "video_projects"("id") ON DELETE CASCADE;
ALTER TABLE "video_thumbnail_templates" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone;

-- A words layer's look saved under a name, for everyone on the site.
CREATE TABLE IF NOT EXISTS "video_text_styles" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" varchar(80) NOT NULL,
  "style" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);
CREATE INDEX IF NOT EXISTS "ix_video_text_styles_workspace" ON "video_text_styles" ("workspace_id", "created_at");
