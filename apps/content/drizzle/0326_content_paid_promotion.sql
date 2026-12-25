-- Paid promotion (workspace/docs/ads.md, workspace/docs/youtube/youtube-module.md,
-- Features/18 Part 6): whether somebody pays for an ad on the shelf, and
-- whether an upload told YouTube so. Ads and uploads before this read false.
-- An export's own answer is inside video_render_jobs.ads, one per ad.
ALTER TABLE "video_ads" ADD COLUMN IF NOT EXISTS "paid" boolean NOT NULL DEFAULT false;
ALTER TABLE "promo_youtube_posts" ADD COLUMN IF NOT EXISTS "paid_promotion" boolean NOT NULL DEFAULT false;
