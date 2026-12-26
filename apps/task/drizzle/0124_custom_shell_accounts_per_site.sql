-- An account belongs to the site it was made on (directory task 50, Part 1;
-- Tyler, 13 Dec 2026). A member's account signs in on its own site only, and
-- the same address can sign up again on another site as a separate account.
-- Admins keep one account for every site ("Members only"), so theirs has no
-- site.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "site_id" varchar(36);
ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_site_id_workspaces_id_fk";
ALTER TABLE "users" ADD CONSTRAINT "users_site_id_workspaces_id_fk"
  FOREIGN KEY ("site_id") REFERENCES "workspaces"("id") ON DELETE SET NULL;

-- On a deployment serving several sites, every existing member gets the site
-- it did the most on, read from every table that holds both a person and a
-- site (saved lists, claims, follows, purchases, owned events and the rest,
-- whichever this app has), and the oldest site when it did nothing, or as
-- much on two (Tyler: "Most used site"). A person is any column named user_id
-- or ending in _user_id, so a buyer or an owner counts; the reviewer columns
-- only ever hold admins, and admins are left with none. Nothing to fill in by
-- hand.
--
-- On a deployment serving one site every address is the oldest site, so
-- every member goes there: a member placed on another site record could never
-- sign in. The migration runner says which this is
-- (`custom_shell.multisite`, from CUSTOM_SHELL_WORKSPACE_BASE_DOMAIN).
--
-- A member signed in before this ran may be signed in on another site's
-- address. With several sites, every member is signed out once so each signs
-- in again on their own site. With one site nobody is.
DO $$
DECLARE
  source record;
  multisite boolean := coalesce(current_setting('custom_shell.multisite', true), '') = 'on';
BEGIN
  DROP TABLE IF EXISTS account_site_use;
  CREATE TEMP TABLE account_site_use (user_id text, site_id text, uses bigint);

  FOR source IN
    SELECT c.table_name, c.column_name
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema
     AND t.table_name = c.table_name
     AND t.table_type = 'BASE TABLE'
    WHERE c.table_schema = current_schema()
      AND (c.column_name = 'user_id' OR c.column_name LIKE '%\_user\_id')
      AND c.table_name <> 'users'
      AND EXISTS (
        SELECT 1 FROM information_schema.columns w
        WHERE w.table_schema = c.table_schema
          AND w.table_name = c.table_name
          AND w.column_name = 'workspace_id'
      )
  LOOP
    EXECUTE format(
      'INSERT INTO account_site_use (user_id, site_id, uses)
       SELECT %1$I::text, workspace_id::text, count(*)
       FROM %2$I
       WHERE %1$I IS NOT NULL AND workspace_id IS NOT NULL
       GROUP BY %1$I, workspace_id',
      source.column_name,
      source.table_name
    );
  END LOOP;

  UPDATE "users" AS u
  SET "site_id" = pick.site_id
  FROM (
    SELECT DISTINCT ON (used.user_id) used.user_id, used.site_id
    FROM (
      SELECT user_id, site_id, sum(uses) AS uses
      FROM account_site_use
      GROUP BY user_id, site_id
    ) AS used
    JOIN "workspaces" AS w ON w."id" = used.site_id
    ORDER BY used.user_id, used.uses DESC, w."created_at" ASC
  ) AS pick
  WHERE multisite
    AND u."id" = pick.user_id
    AND u."role" <> 'admin'
    AND u."site_id" IS NULL;

  UPDATE "users"
  SET "site_id" = (SELECT "id" FROM "workspaces" ORDER BY "created_at" ASC LIMIT 1)
  WHERE "role" <> 'admin'
    AND "site_id" IS NULL;

  DROP TABLE account_site_use;

  IF multisite THEN
    DELETE FROM "sessions"
    WHERE "user_id" IN (SELECT "id" FROM "users" WHERE "site_id" IS NOT NULL);
  END IF;
END $$;

-- One account per address on each site, and one with no site. Two partial
-- rules, because one rule over both columns treats every null as different
-- and would let two admins share an address.
-- The old rule is users_email_unique everywhere, but any unique rule on the
-- address alone would refuse a second site's sign-up, whatever its name.
DO $$
DECLARE
  rule record;
BEGIN
  FOR rule IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = '"users"'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) = 'UNIQUE (email)'
  LOOP
    EXECUTE format('ALTER TABLE "users" DROP CONSTRAINT %I', rule.conname);
  END LOOP;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS "ux_users_site_email"
  ON "users" ("site_id", "email") WHERE "site_id" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "ux_users_email_without_site"
  ON "users" ("email") WHERE "site_id" IS NULL;

-- One Google account can sign in to one account on each site.
ALTER TABLE "oauth_accounts" DROP CONSTRAINT IF EXISTS "oauth_accounts_provider_account_unique";
ALTER TABLE "oauth_accounts" DROP CONSTRAINT IF EXISTS "oauth_accounts_provider_account_user_unique";
ALTER TABLE "oauth_accounts" ADD CONSTRAINT "oauth_accounts_provider_account_user_unique"
  UNIQUE ("provider", "provider_account_id", "user_id");
