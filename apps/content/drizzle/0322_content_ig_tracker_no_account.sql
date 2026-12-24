-- IG Account Tracker reads public accounts with no Instagram account
-- (workspace/docs/ig-account-tracker.md, "Reading Instagram"; task
-- workspace/tasks/Tools/07-ig-account-tracker-no-account.md). Tyler, 24 Dec
-- 2026: "i dont think we need to add an account for it to track", "There is
-- only one working proxy on live so use that" and "500 a day".

-- Which proxy those reads go out through: 'auto' until one is picked, 'none'
-- for this computer's own address, or a proxy's id. No reference on purpose: a
-- picked proxy that is deleted has to stop the reads, not fall back to the
-- server's own address, which Instagram refuses.
ALTER TABLE "content_ig_settings" ADD COLUMN IF NOT EXISTS "signed_out_proxy" varchar(36) NOT NULL DEFAULT 'auto';
-- The most of Instagram's pages opened that way in a day, today's count, and
-- when Instagram may be asked again after it refused.
ALTER TABLE "content_ig_settings" ADD COLUMN IF NOT EXISTS "signed_out_posts_per_day" integer NOT NULL DEFAULT 500;
ALTER TABLE "content_ig_settings" ADD COLUMN IF NOT EXISTS "signed_out_views" integer NOT NULL DEFAULT 0;
ALTER TABLE "content_ig_settings" ADD COLUMN IF NOT EXISTS "signed_out_views_on" date;
ALTER TABLE "content_ig_settings" ADD COLUMN IF NOT EXISTS "signed_out_paused_until" timestamp with time zone;

-- Where reading an account's older posts got to with no account. Its page keys
-- mean nothing to a reading account, so "fill_cursor" stays the reading
-- account's own.
ALTER TABLE "content_ig_tallies" ADD COLUMN IF NOT EXISTS "signed_out_cursor" text;
-- An account whose posts Instagram shows to nobody signed out goes straight to
-- a reading account until then.
ALTER TABLE "content_ig_tallies" ADD COLUMN IF NOT EXISTS "hidden_until" timestamp with time zone;
