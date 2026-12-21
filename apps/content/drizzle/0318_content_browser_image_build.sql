-- Profile browsers on the live server (workspace/docs/browser/isolated-sessions.md;
-- task workspace/tasks/Features/12-profile-browsers-on-the-live-server.md).
-- Tyler, 20 Dec 2026: "Build on server1". Content Browser builds the browser
-- image itself after a deploy that changed it, which takes about ten minutes,
-- and an Open in that time waits. The program writes when its build started
-- here at every check-in, so the window can say the browser is being built.
-- NULL when no build is running.
ALTER TABLE "promo_browser_program" ADD COLUMN IF NOT EXISTS "image_building_since" timestamp with time zone;
