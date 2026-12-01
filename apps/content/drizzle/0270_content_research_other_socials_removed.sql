-- Research reads Instagram alone (workspace/docs/ig-research.md; Tyler, 30 Nov
-- 2026: "This feature now focus on instagram only. Remove all other socials").
-- What Research read on X, Reddit and LinkedIn through Promote goes: the
-- searches, accounts and subreddits it watched, the reads Promote ran for it
-- on both sides of the link, the posts they found, and the saved views of the
-- posts list. Vault ideas saved from those posts keep their own copy and stay.
-- Write a post for Promo stays (viral_promo_sends, promo_viral_drafts).
DROP TABLE IF EXISTS "viral_social_watches";
DROP TABLE IF EXISTS "viral_social_posts";
DROP TABLE IF EXISTS "viral_promo_reads";
DROP TABLE IF EXISTS "promo_viral_reads";
DELETE FROM "saved_views" WHERE "screen" LIKE 'viral-posts:%';
DELETE FROM "promo_jobs" WHERE "kind" IN ('viral_read', 'x_viral_read', 'linkedin_viral_read') AND "status" IN ('queued', 'running');
