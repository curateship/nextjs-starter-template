-- Members-only deals (directory task 50, Part 3; Tyler, 13 and 14 Dec 2026).
-- A deal can be kept for the site's paying members: they see its code, and
-- everyone else sees the deal with "Join to unlock".

-- The tick on a deal, and on an owner's request so it is reviewed with the
-- rest of the deal.
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "members_only" boolean NOT NULL DEFAULT false;
ALTER TABLE "promotion_requests" ADD COLUMN IF NOT EXISTS "members_only" boolean NOT NULL DEFAULT false;

-- When the site's members were emailed about this deal. Null until they have
-- been, or for a deal that is not for members. One email a day at most names
-- every new members-only deal, and the newest stamp says whether today's has
-- gone.
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "members_mailed_at" timestamp with time zone;

CREATE INDEX IF NOT EXISTS "ix_promotions_members_unmailed"
  ON "promotions" ("workspace_id", "published_at")
  WHERE "members_only" AND "members_mailed_at" IS NULL;

-- Members who tapped "Stop emails about members-only deals" at the foot of
-- one. One row per site and person: the stop is for that site's emails.
CREATE TABLE IF NOT EXISTS "directory_member_deal_mail_stops" (
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "created_at" timestamp with time zone NOT NULL,
  PRIMARY KEY ("workspace_id", "user_id")
);
