-- One switch for each sign-up box (task newsletters/01, Part 54).
--
-- The boxes on the City tracker page and at the end of a post had their own
-- switches, in City tracker's settings and in Posts' settings. Both are in
-- Settings, Newsletters now, where every box is. A site that had one switched
-- off keeps it off. The old answers stay where they are and nothing reads them,
-- so the version live today still finds its own.
INSERT INTO "newsletter_settings" ("workspace_id", "settings", "updated_at")
SELECT "off"."workspace_id", '{}'::jsonb, now()
FROM (
  SELECT "workspace_id" FROM "city_tracker_settings" WHERE "settings"->'newsletterBox' = 'false'::jsonb
  UNION
  SELECT "workspace_id" FROM "post_settings" WHERE "settings"->'extras'->'signUp' = 'false'::jsonb
) AS "off"
ON CONFLICT ("workspace_id") DO NOTHING;

UPDATE "newsletter_settings" AS "n"
SET "settings" = "n"."settings" || jsonb_build_object('boxes',
  COALESCE("n"."settings"->'boxes', '{}'::jsonb)
    || jsonb_build_object('tracker', COALESCE("n"."settings"->'boxes'->'tracker', '{}'::jsonb) || '{"on": false}'::jsonb))
FROM "city_tracker_settings" AS "t"
WHERE "t"."workspace_id" = "n"."workspace_id" AND "t"."settings"->'newsletterBox' = 'false'::jsonb;

UPDATE "newsletter_settings" AS "n"
SET "settings" = "n"."settings" || jsonb_build_object('boxes',
  COALESCE("n"."settings"->'boxes', '{}'::jsonb)
    || jsonb_build_object('posts', COALESCE("n"."settings"->'boxes'->'posts', '{}'::jsonb) || '{"on": false}'::jsonb))
FROM "post_settings" AS "p"
WHERE "p"."workspace_id" = "n"."workspace_id" AND "p"."settings"->'extras'->'signUp' = 'false'::jsonb;
