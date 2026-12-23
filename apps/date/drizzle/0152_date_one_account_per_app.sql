-- One account per app (task "features/09-one-dashboard-for-all-apps", part 1;
-- Tyler, 23 Dec 2026: "One account per app", and for a second one that
-- already exists, "Delete it in the change").
--
-- Each member keeps their oldest account for each app on a site. A newer one
-- goes with everything tied to it, the way Delete on the Apps block does: the
-- database cascades its cards, chats, messages, walks, settings, page, pair
-- codes, own profile and Google Calendar, and its saved views and a phone no
-- kept account runs on are removed here. Its account's typed name is no
-- longer shown anywhere; the column stays.

-- What the AI already cost says which site and which app it was for, while
-- the accounts are all still here. One cap covers every app (part 10), and a
-- deleted account's spend this month was still spent.
UPDATE "ai_usage_events" e
SET "metadata" = e."metadata" || jsonb_build_object('workspaceId', a."workspace_id", 'app', a."app")
FROM "date_accounts" a
WHERE e."feature" LIKE 'dating-%'
  AND e."user_id" = a."user_id"
  AND a."id" = e."metadata"->>'accountId'
  AND NOT (e."metadata" ? 'workspaceId');

CREATE TEMP TABLE "date_extra_accounts" AS
SELECT ranked."id", ranked."user_id", ranked."phone_id"
FROM (
  SELECT a."id", a."user_id", a."phone_id",
         row_number() OVER (PARTITION BY a."user_id", a."workspace_id", a."app" ORDER BY a."created_at", a."id") AS place
  FROM "date_accounts" a
) ranked
WHERE ranked.place > 1;

DELETE FROM "saved_views" v
USING "date_extra_accounts" x
WHERE v."user_id" = x."user_id" AND v."screen" = 'dating:' || x."id";

-- "Met on another app" pointed at an account that goes: there is no other
-- app's card behind it any more.
UPDATE "date_profiles" SET "seen_on_account_id" = NULL, "seen_on_outcome" = NULL
WHERE "seen_on_account_id" IN (SELECT "id" FROM "date_extra_accounts");

DELETE FROM "date_phones" p
WHERE p."id" IN (SELECT "phone_id" FROM "date_extra_accounts")
  AND NOT EXISTS (
    SELECT 1 FROM "date_accounts" kept
    WHERE kept."phone_id" = p."id" AND kept."id" NOT IN (SELECT "id" FROM "date_extra_accounts")
  );

DELETE FROM "date_accounts" WHERE "id" IN (SELECT "id" FROM "date_extra_accounts");

DROP TABLE "date_extra_accounts";

CREATE UNIQUE INDEX "ux_date_accounts_member_app" ON "date_accounts" ("user_id", "workspace_id", "app");
