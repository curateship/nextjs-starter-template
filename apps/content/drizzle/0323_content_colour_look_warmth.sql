-- Warmth joins the sliders a saved colour look keeps
-- (workspace/docs/clip-colour.md; task Features/18 Part 3). Tyler, 25 Dec 2026:
-- "Add a Warmth slider". A look saved before this has none, which is 0.
ALTER TABLE "video_colour_looks" ADD COLUMN IF NOT EXISTS "warmth" double precision NOT NULL DEFAULT 0;
