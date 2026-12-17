-- The Send to Promo window is gone (Tyler, 16 Dec 2026: "Remove it", task
-- Content/09): every finished export lands on its own project by itself, so
-- the projects last picked in that window (0151) are read by nothing.
DROP TABLE IF EXISTS "video_promo_picks";
