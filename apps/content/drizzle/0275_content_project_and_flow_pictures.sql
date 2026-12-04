-- A picture for every project and flow (workspace/docs/project-and-flow-pictures.md;
-- workspace/tasks/Content/08-project-and-flow-pictures.md). Tyler, 3 Dec 2026:
-- "i want to add a picture for project and flow".
--
-- image_crop: the square part of the picture that shows, as shares of the
-- picture's width and height ({ "x", "y", "width", "height" }, each 0 to 1).
-- Null shows the middle square, so a project's picture from before this
-- starts on its centre crop. A crop is never a new file.
ALTER TABLE "promo_projects" ADD COLUMN IF NOT EXISTS "image_crop" jsonb;

-- A flow's picture: "" for none, or a media address of the owner's, and its crop.
ALTER TABLE "video_flows" ADD COLUMN IF NOT EXISTS "image_url" varchar(2048) NOT NULL DEFAULT '';
ALTER TABLE "video_flows" ADD COLUMN IF NOT EXISTS "image_crop" jsonb;
