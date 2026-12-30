-- People around the site: saving a person, people on events and in posts, the
-- week's spotlight, claims, changes, suggestions, invitations, messages and
-- featured spots (task people/01, Parts 37, 43, 45, 47, 49 and 52 to 55).
--
-- Comes after 0187_cms_people.sql, and after
-- 0181_cms_real_estate_saves_alerts_featured.sql, whose checks this replaces;
-- on live they go in that order.

-- Part 37. A saved item holds a listing, a property or a person, never two.
ALTER TABLE "directory_save_items"
  ADD COLUMN IF NOT EXISTS "person_id" varchar(36)
    REFERENCES "directory_people"("id") ON DELETE CASCADE;
ALTER TABLE "directory_save_items" DROP CONSTRAINT IF EXISTS "directory_save_items_subject_check";
ALTER TABLE "directory_save_items"
  ADD CONSTRAINT "directory_save_items_subject_check"
    CHECK (num_nonnulls("listing_id", "property_id", "person_id") = 1);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_save_items_collection_person"
  ON "directory_save_items" ("collection_id", "person_id");
CREATE INDEX IF NOT EXISTS "ix_directory_save_items_person"
  ON "directory_save_items" ("person_id") WHERE "person_id" IS NOT NULL;

-- Part 43. The people on an event, in the order an admin dragged them into.
CREATE TABLE IF NOT EXISTS "directory_event_people" (
  "event_id" varchar(36) NOT NULL REFERENCES "events"("id") ON DELETE CASCADE,
  "person_id" varchar(36) NOT NULL REFERENCES "directory_people"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "position" integer NOT NULL DEFAULT 0,
  PRIMARY KEY ("event_id", "person_id")
);
CREATE INDEX IF NOT EXISTS "ix_directory_event_people_person" ON "directory_event_people" ("person_id");

-- Part 45. The people whose cards are in a post's published words, written
-- with the words, so a person's page never opens every post.
CREATE TABLE IF NOT EXISTS "directory_post_people" (
  "post_id" varchar(36) NOT NULL REFERENCES "posts"("id") ON DELETE CASCADE,
  "person_id" varchar(36) NOT NULL REFERENCES "directory_people"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  PRIMARY KEY ("post_id", "person_id")
);
CREATE INDEX IF NOT EXISTS "ix_directory_post_people_person" ON "directory_post_people" ("person_id");

-- Part 47. Who the Spotlight row shows in the week that starts on this Monday
-- when nobody was picked by hand.
CREATE TABLE IF NOT EXISTS "directory_people_spotlights" (
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "week" date NOT NULL,
  "person_id" varchar(36) NOT NULL REFERENCES "directory_people"("id") ON DELETE CASCADE,
  PRIMARY KEY ("workspace_id", "week")
);

-- Parts 49 and 51. "Is this you?": the shape of directory_claims. A claim is
-- proved by an email, or by an approved claim on a listing the person works at.
CREATE TABLE IF NOT EXISTS "directory_person_claims" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "person_id" varchar(36) NOT NULL REFERENCES "directory_people"("id") ON DELETE CASCADE,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "contact_email" varchar(255) NOT NULL,
  "message" varchar(1000) NOT NULL DEFAULT '',
  "proof_url" varchar(2000) NOT NULL DEFAULT '',
  "proved_by_listing_id" varchar(36) REFERENCES "directory_listings"("id") ON DELETE SET NULL,
  "email_domain_matches" boolean NOT NULL DEFAULT false,
  -- Part 54: whether visitors may write to them. Theirs to switch off.
  "takes_messages" boolean NOT NULL DEFAULT true,
  "status" varchar(30) NOT NULL DEFAULT 'pending_verification',
  "verify_token_hash" varchar(128),
  "verify_expires_at" timestamp with time zone,
  "verified_at" timestamp with time zone,
  "reviewed_by_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "reviewed_at" timestamp with time zone,
  "review_note" varchar(500) NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "directory_person_claims_status_check"
    CHECK ("status" IN ('pending_verification', 'pending_review', 'approved', 'rejected'))
);
-- One approved claim per person, kept here and not by a check before writing.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_person_claims_approved"
  ON "directory_person_claims" ("person_id") WHERE "status" = 'approved';
CREATE INDEX IF NOT EXISTS "ix_directory_person_claims_status"
  ON "directory_person_claims" ("workspace_id", "status");
CREATE INDEX IF NOT EXISTS "ix_directory_person_claims_user"
  ON "directory_person_claims" ("user_id", "status");
CREATE INDEX IF NOT EXISTS "ix_directory_person_claims_token"
  ON "directory_person_claims" ("verify_token_hash");

-- Part 49. What somebody with a claimed page asked to change, waiting for an
-- admin. One waits at a time.
CREATE TABLE IF NOT EXISTS "directory_person_edits" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "person_id" varchar(36) NOT NULL REFERENCES "directory_people"("id") ON DELETE CASCADE,
  "claim_id" varchar(36) NOT NULL REFERENCES "directory_person_claims"("id") ON DELETE CASCADE,
  "changes" jsonb NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'pending',
  "reviewed_by_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "reviewed_at" timestamp with time zone,
  "review_note" varchar(500) NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "directory_person_edits_status_check" CHECK ("status" IN ('pending', 'approved', 'rejected'))
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_person_edits_pending"
  ON "directory_person_edits" ("person_id") WHERE "status" = 'pending';
CREATE INDEX IF NOT EXISTS "ix_directory_person_edits_status"
  ON "directory_person_edits" ("workspace_id", "status");

-- Part 52. What came in through /add-person. "this_is_me" ones become a
-- published page that belongs to the first account signed in with the proven
-- email; handed_over_at is when that happened.
CREATE TABLE IF NOT EXISTS "directory_person_suggestions" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "first_name" varchar(100) NOT NULL DEFAULT '',
  "last_name" varchar(100) NOT NULL DEFAULT '',
  "role_id" varchar(36) REFERENCES "directory_people_roles"("id") ON DELETE SET NULL,
  "listing_id" varchar(36) REFERENCES "directory_listings"("id") ON DELETE SET NULL,
  "place_name" varchar(200) NOT NULL DEFAULT '',
  "place_address" varchar(300) NOT NULL DEFAULT '',
  "website" varchar(2000) NOT NULL DEFAULT '',
  "tagline" varchar(200) NOT NULL DEFAULT '',
  "contact_email" varchar(255) NOT NULL,
  "this_is_me" boolean NOT NULL DEFAULT false,
  "photo" varchar(600) NOT NULL DEFAULT '',
  "phone" varchar(60) NOT NULL DEFAULT '',
  "status" varchar(30) NOT NULL DEFAULT 'pending_verification',
  "verify_token_hash" varchar(128),
  "verify_expires_at" timestamp with time zone,
  "verified_at" timestamp with time zone,
  "reviewed_by_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "reviewed_at" timestamp with time zone,
  "review_note" varchar(500) NOT NULL DEFAULT '',
  "person_id" varchar(36) REFERENCES "directory_people"("id") ON DELETE SET NULL,
  "handed_over_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "directory_person_suggestions_status_check"
    CHECK ("status" IN ('pending_verification', 'pending_review', 'approved', 'rejected')),
  CONSTRAINT "directory_person_suggestions_name_check" CHECK ("first_name" <> '' OR "last_name" <> ''),
  -- Only somebody writing about themselves gives a photo or a phone number.
  CONSTRAINT "directory_person_suggestions_me_check" CHECK ("this_is_me" OR ("photo" = '' AND "phone" = ''))
);
CREATE INDEX IF NOT EXISTS "ix_directory_person_suggestions_status"
  ON "directory_person_suggestions" ("workspace_id", "status");
CREATE INDEX IF NOT EXISTS "ix_directory_person_suggestions_token"
  ON "directory_person_suggestions" ("verify_token_hash");
CREATE INDEX IF NOT EXISTS "ix_directory_person_suggestions_person"
  ON "directory_person_suggestions" ("person_id") WHERE "person_id" IS NOT NULL;

-- Part 53. Invitations sent. directory_claim_outreach names a listing on every
-- row, so these have their own table. The opt-outs are shared.
CREATE TABLE IF NOT EXISTS "directory_person_invitations" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "person_id" varchar(36) NOT NULL REFERENCES "directory_people"("id") ON DELETE CASCADE,
  "email" varchar(255) NOT NULL,
  "sent_by_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "sent_at" timestamp with time zone NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_person_invitations_once"
  ON "directory_person_invitations" ("person_id", lower("email"));

-- Part 54. A message goes to a listing's owner, about a job, or to a person.
ALTER TABLE "directory_owner_messages"
  ADD COLUMN IF NOT EXISTS "person_id" varchar(36)
    REFERENCES "directory_people"("id") ON DELETE CASCADE;
ALTER TABLE "directory_owner_messages" DROP CONSTRAINT IF EXISTS "directory_owner_messages_subject_check";
ALTER TABLE "directory_owner_messages"
  ADD CONSTRAINT "directory_owner_messages_subject_check"
    CHECK (num_nonnulls("listing_id", "job_id", "person_id") = 1);
CREATE INDEX IF NOT EXISTS "ix_directory_owner_messages_person"
  ON "directory_owner_messages" ("person_id") WHERE "person_id" IS NOT NULL;

-- Part 55. An admin's free switch on a person.
ALTER TABLE "directory_people"
  ADD COLUMN IF NOT EXISTS "featured" boolean NOT NULL DEFAULT false;

ALTER TABLE "directory_featured_plans" DROP CONSTRAINT IF EXISTS "directory_featured_plans_kind_check";
ALTER TABLE "directory_featured_plans"
  ADD CONSTRAINT "directory_featured_plans_kind_check"
    CHECK ("kind" IN ('listing', 'event', 'deal', 'property', 'person'));
ALTER TABLE "directory_featured_plans" DROP CONSTRAINT IF EXISTS "directory_featured_plans_duration_check";
ALTER TABLE "directory_featured_plans"
  ADD CONSTRAINT "directory_featured_plans_duration_check" CHECK (
    ("kind" = 'listing' AND "renews_monthly" AND "duration_days" IS NULL)
    OR ("kind" = 'listing' AND NOT "renews_monthly" AND "duration_days" BETWEEN 1 AND 3650)
    OR ("kind" = 'event' AND NOT "renews_monthly" AND "duration_days" IS NULL)
    OR ("kind" IN ('deal', 'property', 'person') AND NOT "renews_monthly" AND "duration_days" BETWEEN 1 AND 3650)
  );

-- A person's checkout and spot hang on their own claim and no listing's.
-- Deleting the person is refused while a checkout is open.
ALTER TABLE "directory_featured_checkouts" ALTER COLUMN "claim_id" DROP NOT NULL;
ALTER TABLE "directory_featured_checkouts"
  ADD COLUMN IF NOT EXISTS "person_id" varchar(36)
    REFERENCES "directory_people"("id") ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS "person_claim_id" varchar(36)
    REFERENCES "directory_person_claims"("id") ON DELETE CASCADE;
ALTER TABLE "directory_featured_checkouts" DROP CONSTRAINT IF EXISTS "directory_featured_checkouts_subject_check";
ALTER TABLE "directory_featured_checkouts"
  ADD CONSTRAINT "directory_featured_checkouts_subject_check"
    CHECK (num_nonnulls("listing_id", "event_id", "promotion_id", "property_id", "person_id") = 1);
ALTER TABLE "directory_featured_checkouts" DROP CONSTRAINT IF EXISTS "directory_featured_checkouts_claim_check";
ALTER TABLE "directory_featured_checkouts"
  ADD CONSTRAINT "directory_featured_checkouts_claim_check" CHECK (
    num_nonnulls("claim_id", "person_claim_id") = 1
    AND ("person_id" IS NULL) = ("person_claim_id" IS NULL)
  );
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_featured_checkouts_person"
  ON "directory_featured_checkouts" ("workspace_id", "person_id");

ALTER TABLE "directory_featured_entitlements" ALTER COLUMN "claim_id" DROP NOT NULL;
ALTER TABLE "directory_featured_entitlements"
  ADD COLUMN IF NOT EXISTS "person_id" varchar(36)
    REFERENCES "directory_people"("id") ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS "person_claim_id" varchar(36)
    REFERENCES "directory_person_claims"("id") ON DELETE CASCADE;
ALTER TABLE "directory_featured_entitlements" DROP CONSTRAINT IF EXISTS "directory_featured_entitlements_subject_check";
ALTER TABLE "directory_featured_entitlements"
  ADD CONSTRAINT "directory_featured_entitlements_subject_check"
    CHECK (num_nonnulls("listing_id", "event_id", "promotion_id", "property_id", "person_id") = 1);
ALTER TABLE "directory_featured_entitlements" DROP CONSTRAINT IF EXISTS "directory_featured_entitlements_claim_check";
ALTER TABLE "directory_featured_entitlements"
  ADD CONSTRAINT "directory_featured_entitlements_claim_check" CHECK (
    num_nonnulls("claim_id", "person_claim_id") = 1
    AND ("person_id" IS NULL) = ("person_claim_id" IS NULL)
  );
CREATE INDEX IF NOT EXISTS "ix_directory_featured_entitlements_person_active"
  ON "directory_featured_entitlements" ("person_id", "status", "ends_at");
