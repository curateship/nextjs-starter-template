-- The Copy trade dashboard's link in the admin's left menu, straight after
-- Bots (Tyler, 30 Dec 2026: 'Build a new 3 panel dashboard called "Copy
-- trade"', and "Admins only for now"). The menus saved for members and app
-- roles are never touched.
--
-- Beside Bots means beside it wherever it sits: a Bots link nested under
-- another entry gets Copy trade nested right after it. A menu with no Bots
-- link gets it after its Trade link. A menu with neither, or one that has a
-- Copy trade link already, is left exactly as it was, and Settings, Left menu
-- can add it.
CREATE FUNCTION pg_temp.is_page(href text, page text) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(coalesce(href, '')) ~ ('^' || page || '(/|\?|#|$)')
$$;

CREATE FUNCTION pg_temp.add_copy_trade(sections jsonb, after_page text) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
  section jsonb;
  entry jsonb;
  child jsonb;
  new_children jsonb;
  new_entries jsonb;
  result jsonb := '[]'::jsonb;
  placed boolean := false;
BEGIN
  FOR section IN SELECT value FROM jsonb_array_elements(sections) LOOP
    IF jsonb_typeof(section -> 'entries') IS DISTINCT FROM 'array' THEN
      result := result || jsonb_build_array(section);
      CONTINUE;
    END IF;
    new_entries := '[]'::jsonb;
    FOR entry IN SELECT value FROM jsonb_array_elements(section -> 'entries') LOOP
      IF NOT placed AND jsonb_typeof(entry -> 'children') = 'array' THEN
        new_children := '[]'::jsonb;
        FOR child IN SELECT value FROM jsonb_array_elements(entry -> 'children') LOOP
          new_children := new_children || jsonb_build_array(child);
          IF NOT placed AND pg_temp.is_page(child ->> 'href', after_page) THEN
            placed := true;
            new_children := new_children || jsonb_build_array(jsonb_build_object(
              'id', 'child-copy-trade',
              'href', '/copy-trade',
              'label', 'Copy trade',
              'visible', true
            ));
          END IF;
        END LOOP;
        entry := jsonb_set(entry, '{children}', new_children);
      END IF;
      new_entries := new_entries || jsonb_build_array(entry);
      IF NOT placed AND pg_temp.is_page(entry ->> 'href', after_page) THEN
        placed := true;
        new_entries := new_entries || jsonb_build_array(jsonb_build_object(
          'id', 'item-copy-trade',
          'type', 'item',
          'label', 'Copy trade',
          'href', '/copy-trade',
          'icon', 'copy',
          'roles', jsonb_build_array('admin'),
          'visible', true
        ));
      END IF;
    END LOOP;
    result := result || jsonb_build_array(jsonb_set(section, '{entries}', new_entries));
  END LOOP;
  RETURN CASE WHEN placed THEN result END;
END;
$$;

UPDATE "workspaces" AS w
SET
  "settings" = jsonb_set(w."settings", '{sections}', menu.sections),
  "updated_at" = now()
FROM (
  SELECT
    "id",
    coalesce(
      pg_temp.add_copy_trade("settings" -> 'sections', '/bots'),
      pg_temp.add_copy_trade("settings" -> 'sections', '/trade')
    ) AS sections
  FROM "workspaces"
  WHERE jsonb_typeof("settings" -> 'sections') = 'array'
    AND lower(("settings" -> 'sections')::text) !~ '"/copy-trade'
) AS menu
WHERE w."id" = menu."id"
  AND menu.sections IS NOT NULL;

DROP FUNCTION pg_temp.add_copy_trade(jsonb, text);
DROP FUNCTION pg_temp.is_page(text, text);
