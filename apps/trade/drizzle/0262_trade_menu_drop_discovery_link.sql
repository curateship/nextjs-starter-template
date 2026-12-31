-- Discovery, the dashboard that listed every exchange's markets in one table,
-- is gone (Tyler, 30 Dec 2026: "Can you remove the discovery dashboard,
-- features, its codes and codes that are related to it"). Its address,
-- /admin/markets, now opens nothing: it is gone, not forwarded, as Social went.
--
-- Every saved link to it comes out, in any mix of capitals, wherever it sits.
-- Anything that was nested under a removed link moves up into its place, so
-- nothing else is lost. A menu without one is left exactly as it was.
--
-- trade_prefs.market_explorer, with each account's saved views, is left in
-- place. The app no longer reads or writes it. Dropping it deletes those views
-- for good, and doing that while the old release is still serving would break
-- that release's reads of it until the new one takes over.
CREATE FUNCTION pg_temp.is_discovery(href text) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(coalesce(href, '')) ~ '^/admin/markets(/|\?|#|$)'
$$;

CREATE FUNCTION pg_temp.drop_discovery(sections jsonb) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
  section jsonb;
  entry jsonb;
  kept_children jsonb;
  new_entries jsonb;
  result jsonb := '[]'::jsonb;
BEGIN
  FOR section IN SELECT value FROM jsonb_array_elements(sections) LOOP
    IF jsonb_typeof(section -> 'entries') IS DISTINCT FROM 'array' THEN
      result := result || jsonb_build_array(section);
      CONTINUE;
    END IF;
    new_entries := '[]'::jsonb;
    FOR entry IN SELECT value FROM jsonb_array_elements(section -> 'entries') LOOP
      kept_children := '[]'::jsonb;
      IF jsonb_typeof(entry -> 'children') = 'array' THEN
        SELECT coalesce(jsonb_agg(c.child ORDER BY c.ord), '[]'::jsonb)
        INTO kept_children
        FROM jsonb_array_elements(entry -> 'children') WITH ORDINALITY AS c(child, ord)
        WHERE NOT pg_temp.is_discovery(c.child ->> 'href');
        entry := jsonb_set(entry, '{children}', kept_children);
      END IF;
      IF pg_temp.is_discovery(entry ->> 'href') THEN
        new_entries := new_entries || kept_children;
      ELSE
        new_entries := new_entries || jsonb_build_array(entry);
      END IF;
    END LOOP;
    result := result || jsonb_build_array(jsonb_set(section, '{entries}', new_entries));
  END LOOP;
  RETURN result;
END;
$$;

-- 1. Each site's saved left menu.
UPDATE "workspaces"
SET
  "settings" = jsonb_set("settings", '{sections}', pg_temp.drop_discovery("settings" -> 'sections')),
  "updated_at" = now()
WHERE jsonb_typeof("settings" -> 'sections') = 'array'
  AND lower(("settings" -> 'sections')::text) LIKE '%"/admin/markets%';

-- 2. The members' and app roles' saved menus.
UPDATE "settings"
SET "settings" = jsonb_set("settings", '{memberSections}', pg_temp.drop_discovery("settings" -> 'memberSections'))
WHERE jsonb_typeof("settings" -> 'memberSections') = 'array'
  AND lower(("settings" -> 'memberSections')::text) LIKE '%"/admin/markets%';

UPDATE "settings"
SET "settings" = jsonb_set(
  "settings",
  '{roleSections}',
  (
    SELECT coalesce(jsonb_object_agg(
      r.key,
      CASE WHEN jsonb_typeof(r.value) = 'array' THEN pg_temp.drop_discovery(r.value) ELSE r.value END
    ), '{}'::jsonb)
    FROM jsonb_each("settings" -> 'roleSections') AS r
  )
)
WHERE jsonb_typeof("settings" -> 'roleSections') = 'object'
  AND lower(("settings" -> 'roleSections')::text) LIKE '%"/admin/markets%';

-- 3. The shortcuts at the top of the left menu, and a start page set to it,
--    which goes back to the default by being taken out.
UPDATE "settings"
SET "settings" = jsonb_set(
  "settings",
  '{topLeftShortcuts}',
  coalesce((
    SELECT jsonb_agg(t.shortcut ORDER BY t.ord)
    FROM jsonb_array_elements("settings" -> 'topLeftShortcuts') WITH ORDINALITY AS t(shortcut, ord)
    WHERE NOT pg_temp.is_discovery(t.shortcut ->> 'href')
  ), '[]'::jsonb)
)
WHERE jsonb_typeof("settings" -> 'topLeftShortcuts') = 'array'
  AND lower(("settings" -> 'topLeftShortcuts')::text) LIKE '%"/admin/markets%';

UPDATE "settings"
SET "settings" = "settings" - 'adminRoute'
WHERE pg_temp.is_discovery("settings" ->> 'adminRoute');

UPDATE "settings"
SET "settings" = "settings" - 'memberHomeRoute'
WHERE pg_temp.is_discovery("settings" ->> 'memberHomeRoute');

DROP FUNCTION pg_temp.drop_discovery(jsonb);
DROP FUNCTION pg_temp.is_discovery(text);
