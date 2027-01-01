-- Public trader profiles, following and copying another member, and the fee
-- on a copy are gone (Tyler, 31 Dec 2026: "Remove all of it, in this task",
-- and "nobody is using the public profiles or any copy trade features").
-- Copy trade, which copies a Hyperliquid wallet, replaces them.
--
-- No table is dropped here. The release before this one still reads them until
-- the new one takes over, so they go one release later.

-- 1. A copy of a member stops for good, and what it bought stays open. A copy
--    of a Hyperliquid wallet has no member and is left alone.
DELETE FROM "trade_copy_legs"
WHERE "copy_id" IN (SELECT "id" FROM "trade_copies" WHERE "trader_user_id" IS NOT NULL);

UPDATE "trade_copies"
SET "status" = 'stopped', "stopped_at" = now(), "updated_at" = now()
WHERE "trader_user_id" IS NOT NULL AND "status" <> 'stopped';

-- 2. The new release saves the real-money switch without naming the fee, so
--    the fee's two columns need something to start from.
ALTER TABLE "trade_copy_config" ALTER COLUMN "fee_rate" SET DEFAULT 0;
ALTER TABLE "trade_copy_config" ALTER COLUMN "trader_share" SET DEFAULT 0;

-- 3. Old bell notices keep their words and lose their link.
UPDATE "trade_notice_links"
SET "href" = NULL
WHERE "href" ~ '^/(t/|(traders|following)(/|\?|#|$))';

-- 4. Every saved link to a removed page comes out, in any mix of capitals and
--    in whichever menu it sits. Anything nested under it moves up into its
--    place. /copy-trade?view=traders is another page and stays.
CREATE FUNCTION pg_temp.is_removed(href text) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(coalesce(href, '')) ~ '^/(t/|(traders|following|admin/profiles|admin/copy-trading)(/|\?|#|$))'
$$;

CREATE FUNCTION pg_temp.drop_removed(value jsonb) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
  item jsonb;
  result jsonb;
BEGIN
  IF jsonb_typeof(value) = 'array' THEN
    result := '[]'::jsonb;
    FOR item IN SELECT a.v FROM jsonb_array_elements(value) WITH ORDINALITY AS a(v, ord) ORDER BY a.ord LOOP
      IF jsonb_typeof(item) = 'object' AND pg_temp.is_removed(item ->> 'href') THEN
        IF jsonb_typeof(item -> 'children') = 'array' THEN
          result := result || pg_temp.drop_removed(item -> 'children');
        END IF;
      ELSE
        result := result || jsonb_build_array(pg_temp.drop_removed(item));
      END IF;
    END LOOP;
    RETURN result;
  END IF;
  IF jsonb_typeof(value) = 'object' THEN
    SELECT coalesce(jsonb_object_agg(o.key, pg_temp.drop_removed(o.value)), '{}'::jsonb)
    INTO result
    FROM jsonb_each(value) AS o;
    RETURN result;
  END IF;
  RETURN value;
END;
$$;

UPDATE "workspaces"
SET "settings" = pg_temp.drop_removed("settings"), "updated_at" = now()
WHERE lower("settings"::text) ~ '"/(t/|traders|following|admin/profiles|admin/copy-trading)';

UPDATE "settings"
SET "settings" = pg_temp.drop_removed("settings")
WHERE lower("settings"::text) ~ '"/(t/|traders|following|admin/profiles|admin/copy-trading)';

-- 5. A start page set to one goes back to the default by being taken out.
UPDATE "settings"
SET "settings" = "settings" - 'adminRoute'
WHERE pg_temp.is_removed("settings" ->> 'adminRoute');

UPDATE "settings"
SET "settings" = "settings" - 'memberHomeRoute'
WHERE pg_temp.is_removed("settings" ->> 'memberHomeRoute');

DROP FUNCTION pg_temp.drop_removed(jsonb);
DROP FUNCTION pg_temp.is_removed(text);
