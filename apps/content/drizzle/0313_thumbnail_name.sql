-- A thumbnail's own name, set with Rename on its card's right-click menu on a
-- project's Content (Tyler, 16 Dec 2026: right-click "should all have the same
-- functions", then "Same core + extras"). Null keeps the name lists make for it
-- from its YouTube title, its video or its shape ("Wide thumbnail 2"). Never
-- what YouTube gets: that stays the title.
ALTER TABLE "video_thumbnails" ADD COLUMN IF NOT EXISTS "name" varchar(200);
