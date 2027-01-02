-- What a business owner does from their own dashboard (task directory/52,
-- Stage 4). Everything here only adds.

-- Part 48: when the owner marked a visitor's message answered.
ALTER TABLE "directory_owner_messages"
  ADD COLUMN IF NOT EXISTS "answered_at" timestamptz;

-- Part 35: a "Closed for good" report sent by the listing's own owner.
-- Part 22: when the owner said the page a visitor reported is right.
ALTER TABLE "directory_listing_reports"
  ADD COLUMN IF NOT EXISTS "from_owner" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "owner_says_right_at" timestamptz;

-- An owner says so once. The admin answers it, or the owner takes it back.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_listing_reports_owner_closed"
  ON "directory_listing_reports" ("listing_id")
  WHERE "from_owner" AND "status" = 'open';

-- Part 28: a question from an owner, and the admin's answer.
CREATE TABLE IF NOT EXISTS "directory_owner_questions" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "listing_id" varchar(36) NOT NULL REFERENCES "directory_listings"("id") ON DELETE CASCADE,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "question" varchar(1000) NOT NULL,
  "answer" varchar(1000) NOT NULL DEFAULT '',
  "answered_at" timestamptz,
  "answered_by_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS "ix_directory_owner_questions_workspace"
  ON "directory_owner_questions" ("workspace_id", "created_at");
CREATE INDEX IF NOT EXISTS "ix_directory_owner_questions_listing"
  ON "directory_owner_questions" ("listing_id");

-- Part 39: an owner who wants one email when a sold out featured spot is
-- free. The row goes when the email does. `listing_id` is the dashboard the
-- email opens, so it goes with the listing.
CREATE TABLE IF NOT EXISTS "directory_spot_waits" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "plan_id" varchar(36) NOT NULL REFERENCES "directory_featured_plans"("id") ON DELETE CASCADE,
  "listing_id" varchar(36) NOT NULL REFERENCES "directory_listings"("id") ON DELETE CASCADE,
  "created_at" timestamptz NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_spot_waits_user_plan"
  ON "directory_spot_waits" ("user_id", "plan_id");
CREATE INDEX IF NOT EXISTS "ix_directory_spot_waits_listing"
  ON "directory_spot_waits" ("listing_id");
