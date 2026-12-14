-- The readers' choice vote (directory task 50, Part 2; Tyler's picks,
-- 13 Dec 2026). An admin runs an awards event such as "Best of Toronto 2026"
-- with several questions, each naming one category. Visitors vote by email
-- link with no account, one vote per email in each question. Nothing is
-- shown until voting closes; then the winner and two finalists of each
-- question keep a badge on their listing for good.

-- The awards event. Opening and closing are a day and a clock time read in
-- the site's time zone, as an event's are. The three stamps are claimed by
-- the background job before it acts, so two app processes never send the
-- owners' emails twice or count twice.
CREATE TABLE IF NOT EXISTS "directory_awards" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "title" varchar(200) NOT NULL,
  "slug" varchar(160) NOT NULL,
  "intro" varchar(1000) NOT NULL DEFAULT '',
  "status" varchar(20) NOT NULL DEFAULT 'draft',
  "opens_date" varchar(10) NOT NULL,
  "opens_time" varchar(5) NOT NULL,
  "closes_date" varchar(10) NOT NULL,
  "closes_time" varchar(5) NOT NULL,
  "published_at" timestamp with time zone,
  "opening_mail_at" timestamp with time zone,
  "results_at" timestamp with time zone,
  "results_mail_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "directory_awards_status_check" CHECK ("status" IN ('draft', 'published')),
  CONSTRAINT "directory_awards_closes_after_opens_check"
    CHECK (("closes_date" || 'T' || "closes_time") > ("opens_date" || 'T' || "opens_time"))
);

CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_awards_workspace_slug"
  ON "directory_awards" ("workspace_id", "slug");
CREATE INDEX IF NOT EXISTS "ix_directory_awards_workspace_status"
  ON "directory_awards" ("workspace_id", "status");

-- One question, "Best patio", on one category. Every published listing in
-- that category is on its ballot. A deleted category leaves the question with
-- nothing to vote for rather than deleting the question and its votes.
CREATE TABLE IF NOT EXISTS "directory_award_questions" (
  "id" varchar(36) PRIMARY KEY,
  "award_id" varchar(36) NOT NULL REFERENCES "directory_awards"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "title" varchar(120) NOT NULL,
  "category_id" varchar(36) REFERENCES "categories"("id") ON DELETE SET NULL,
  "position" integer NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  CONSTRAINT "directory_award_questions_position_check" CHECK ("position" >= 0)
);

CREATE INDEX IF NOT EXISTS "ix_directory_award_questions_award"
  ON "directory_award_questions" ("award_id", "position");

-- A ballot sent and waiting for its email link. Its picks count for nothing
-- until the link is tapped. The token's hash goes when it is used.
CREATE TABLE IF NOT EXISTS "directory_award_ballots" (
  "id" varchar(36) PRIMARY KEY,
  "award_id" varchar(36) NOT NULL REFERENCES "directory_awards"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "email" varchar(255) NOT NULL,
  "picks" jsonb NOT NULL,
  "newsletter" boolean NOT NULL DEFAULT false,
  "token_hash" varchar(128),
  "expires_at" timestamp with time zone NOT NULL,
  "confirmed_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_award_ballots_token"
  ON "directory_award_ballots" ("token_hash");
CREATE INDEX IF NOT EXISTS "ix_directory_award_ballots_award"
  ON "directory_award_ballots" ("award_id");

-- A vote that counts: written when the link is tapped. The unique index is
-- "once per question": the first confirmed vote from an email stands. A
-- deleted listing takes its votes with it.
CREATE TABLE IF NOT EXISTS "directory_award_votes" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "award_id" varchar(36) NOT NULL REFERENCES "directory_awards"("id") ON DELETE CASCADE,
  "question_id" varchar(36) NOT NULL REFERENCES "directory_award_questions"("id") ON DELETE CASCADE,
  "listing_id" varchar(36) NOT NULL REFERENCES "directory_listings"("id") ON DELETE CASCADE,
  "email" varchar(255) NOT NULL,
  "ballot_id" varchar(36) REFERENCES "directory_award_ballots"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_award_votes_question_email"
  ON "directory_award_votes" ("question_id", "email");
CREATE INDEX IF NOT EXISTS "ix_directory_award_votes_question_listing"
  ON "directory_award_votes" ("question_id", "listing_id");

-- The winner and finalists of each question, written once when voting
-- closes. They are the badges, kept for good: a later event never touches
-- them. "votes" is the count at closing, shown to the admin only.
CREATE TABLE IF NOT EXISTS "directory_award_places" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "award_id" varchar(36) NOT NULL REFERENCES "directory_awards"("id") ON DELETE CASCADE,
  "question_id" varchar(36) NOT NULL REFERENCES "directory_award_questions"("id") ON DELETE CASCADE,
  "listing_id" varchar(36) NOT NULL REFERENCES "directory_listings"("id") ON DELETE CASCADE,
  "place" varchar(20) NOT NULL,
  "votes" integer NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  CONSTRAINT "directory_award_places_place_check" CHECK ("place" IN ('winner', 'finalist')),
  CONSTRAINT "directory_award_places_votes_check" CHECK ("votes" > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_award_places_question_listing"
  ON "directory_award_places" ("question_id", "listing_id");
CREATE INDEX IF NOT EXISTS "ix_directory_award_places_listing"
  ON "directory_award_places" ("workspace_id", "listing_id");
