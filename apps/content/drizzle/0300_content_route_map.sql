-- The route map (route-map.md). The two Google Maps keys pasted on Settings →
-- YouTube, scrambled like the other keys: the server's, which looks places up
-- and makes map pictures and never leaves the server, and the page's, limited
-- to the site's address, which draws Google's map in the browser. And each
-- video's route: the city
-- its places are looked up near, each place found or put there by hand, and
-- the two switches. One row per video, made by the Route card; deleting the
-- video removes it.
ALTER TABLE "video_settings" ADD COLUMN IF NOT EXISTS "google_maps_key" text;
ALTER TABLE "video_settings" ADD COLUMN IF NOT EXISTS "google_maps_browser_key" text;

CREATE TABLE IF NOT EXISTS "video_routes" (
  "video_id" varchar(36) PRIMARY KEY REFERENCES "video_project_videos" ("id") ON DELETE CASCADE,
  "route" jsonb NOT NULL,
  "updated_at" timestamptz NOT NULL
);
