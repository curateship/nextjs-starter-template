-- One Dating dashboard for every app (task
-- "features/09-one-dashboard-for-all-apps"; Tyler, 23 Dec 2026: "You once,
-- Rules per app", "One cap for everything", "A fresh page", "Each app, and
-- everything"). What is the member's own, rather than one app's, moves off
-- the accounts, so deleting an app never takes it along.

-- The member on one site: what they typed under You, the one AI cap, and
-- Pause everything, which is its own switch beside each app's pause.
CREATE TABLE "date_members" (
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "values" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "paused_at" timestamptz,
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("user_id", "workspace_id")
);

-- You and the cap start from the member's oldest account.
INSERT INTO "date_members" ("user_id", "workspace_id", "values", "updated_at")
SELECT DISTINCT ON (a."user_id", a."workspace_id")
       a."user_id", a."workspace_id",
       coalesce(
         (SELECT jsonb_object_agg(kept.key, kept.value)
          FROM jsonb_each(s."values") AS kept(key, value)
          WHERE kept.key IN ('aboutMe', 'examples', 'learnFromSends', 'style', 'lookingFor', 'dealbreakers',
                             'ageMin', 'ageMax', 'maxDistanceKm', 'knownPeople', 'spendCapDollars')),
         '{}'::jsonb
       ),
       now()
FROM "date_accounts" a
LEFT JOIN "date_settings" s ON s."account_id" = a."id"
ORDER BY a."user_id", a."workspace_id", a."created_at", a."id";

-- Each app keeps the Rules it has, and nothing else.
UPDATE "date_settings"
SET "values" = "values" - ARRAY['aboutMe', 'examples', 'learnFromSends', 'style', 'lookingFor', 'dealbreakers',
                                'ageMin', 'ageMax', 'maxDistanceKm', 'knownPeople', 'spendCapDollars'];

-- The left page: one per member per site, and everyone starts with the
-- standard blocks. The pages written per account are dropped with their
-- covers, hidden rows, orders and widget layouts.
CREATE TABLE "date_member_pages" (
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "body" text NOT NULL DEFAULT '',
  "cover_url" text,
  "cover_images" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "locked" boolean NOT NULL DEFAULT false,
  "widgets" jsonb,
  "hidden_sections" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "section_order" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "updated_at" timestamptz NOT NULL,
  PRIMARY KEY ("user_id", "workspace_id")
);
DROP TABLE "date_pages";

-- No account is "open" any more.
DROP TABLE "date_account_picks";

-- One Google Calendar for every app: the oldest account's connection stays.
-- A date written through a dropped one forgets its event, so the next change
-- to it is written to the calendar that is kept.
UPDATE "date_matches" m SET "google_event_id" = ''
FROM "date_google_calendars" g
WHERE m."account_id" = g."account_id"
  AND EXISTS (
    SELECT 1 FROM "date_google_calendars" older
    JOIN "date_accounts" oa ON oa."id" = older."account_id"
    JOIN "date_accounts" ga ON ga."id" = g."account_id"
    WHERE older."user_id" = g."user_id" AND older."workspace_id" = g."workspace_id"
      AND (oa."created_at", oa."id") < (ga."created_at", ga."id")
  );
DELETE FROM "date_google_calendars" g
USING "date_google_calendars" older, "date_accounts" oa, "date_accounts" ga
WHERE oa."id" = older."account_id" AND ga."id" = g."account_id"
  AND older."user_id" = g."user_id" AND older."workspace_id" = g."workspace_id"
  AND (oa."created_at", oa."id") < (ga."created_at", ga."id");
ALTER TABLE "date_google_calendars" DROP CONSTRAINT "date_google_calendars_pkey";
ALTER TABLE "date_google_calendars" DROP COLUMN "account_id";
ALTER TABLE "date_google_calendars" ADD PRIMARY KEY ("user_id", "workspace_id");

-- Saved views are the member's: a view saved on an account's dashboard keeps
-- its filters and gains that account's app as its tab.
UPDATE "saved_views" v
SET "screen" = 'dating:' || a."workspace_id",
    "filters" = v."filters" || jsonb_build_object('app', a."app")
FROM "date_accounts" a
WHERE v."user_id" = a."user_id" AND v."screen" = 'dating:' || a."id";
