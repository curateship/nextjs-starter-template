-- The Editors block's "No project", and thumbnails that belong to a project
-- rather than to one video (workspace/docs/editors-block.md,
-- workspace/docs/thumbnails.md; workspace/tasks/Tools/05-editors-and-research-blocks.md).
-- Tyler, 3 Dec 2026: "We're just adding an extra wrinkle to it so that users
-- can generate video or carousel thats off projects", and "a thumbnail is not
-- a video so an image editor deosnt belong in something called video editor".
--
-- is_no_project: the one video project and the one carousel project, under
-- the same id, that hold a person's videos, carousels and thumbnails made
-- with No project. It has no `promo_projects` row, so no list of projects
-- shows it, and `adoptLooseParts` leaves it alone. One per person.
ALTER TABLE "video_projects" ADD COLUMN IF NOT EXISTS "is_no_project" boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS "ux_video_projects_one_no_project"
  ON "video_projects" ("user_id") WHERE "is_no_project";

ALTER TABLE "video_carousel_projects" ADD COLUMN IF NOT EXISTS "is_no_project" boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS "ux_video_carousel_projects_one_no_project"
  ON "video_carousel_projects" ("user_id") WHERE "is_no_project";

-- project_id: the project a thumbnail belongs to, filled from its video's
-- project. video_id: the video it is for, now optional ("For video"); a
-- thumbnail with none has no star. Deleting the video still deletes the
-- thumbnails made for it, as before.
ALTER TABLE "video_thumbnails" ADD COLUMN IF NOT EXISTS "project_id" varchar(36)
  REFERENCES "video_projects"("id") ON DELETE CASCADE;
UPDATE "video_thumbnails" AS t
  SET "project_id" = v."project_id"
  FROM "video_project_videos" AS v
  WHERE v."id" = t."video_id" AND t."project_id" IS NULL;
ALTER TABLE "video_thumbnails" ALTER COLUMN "project_id" SET NOT NULL;
ALTER TABLE "video_thumbnails" ALTER COLUMN "video_id" DROP NOT NULL;
CREATE INDEX IF NOT EXISTS "ix_video_thumbnails_project_created"
  ON "video_thumbnails" ("project_id", "created_at");
