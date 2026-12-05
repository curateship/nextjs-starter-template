-- TikTok Account Tracker (workspace/docs/tiktok-account-tracker.md;
-- workspace/tasks/Features/01-content-features.md, Part 3). It is IG Account
-- Tracker on TikTok, so a TikTok account is a tally in the same tables, told
-- apart by its network. Every tally from before this is Instagram's.
ALTER TABLE "content_ig_tallies" ADD COLUMN IF NOT EXISTS "network" varchar(20) NOT NULL DEFAULT 'instagram';
ALTER TABLE "content_ig_tallies" DROP CONSTRAINT IF EXISTS "content_ig_tallies_network_check";
ALTER TABLE "content_ig_tallies" ADD CONSTRAINT "content_ig_tallies_network_check" CHECK ("network" IN ('instagram', 'tiktok'));

-- The sample TikTok tally is made once per person, apart from the Instagram one.
CREATE TABLE IF NOT EXISTS "content_tiktok_tally_sample_made" (
  "owner_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "made_at" timestamp with time zone NOT NULL
);
