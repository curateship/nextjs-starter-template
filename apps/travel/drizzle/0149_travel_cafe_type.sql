-- Food is called Restaurant, and Cafe is a built-in activity type beside it
-- (Travel features 11, part 4; Tyler, 29 Dec 2026: "Restaurant everywhere").
-- A new person gets both from DEFAULT_TYPES in src/lib/travel/activity-types.ts.
--
-- Food keeps its stored key, "food", and changes name only. Someone who renamed
-- it keeps their name, and someone with another type called Restaurant keeps
-- Food, so nobody has two of one name.
UPDATE "travel_activity_types" food SET "name" = 'Restaurant'
WHERE food."builtin" = 'food'
  AND food."name" = 'Food'
  AND NOT EXISTS (
    SELECT 1 FROM "travel_activity_types" own
    WHERE own."owner_user_id" = food."owner_user_id"
      AND own."id" <> food."id"
      AND lower(btrim(own."name")) = 'restaurant'
  );
-- Someone with a type of their own called Cafe, in any capitals and with or
-- without its accent, keeps it with its icon and colour, and it becomes the
-- built-in one: their first, if they have two. A built-in type they renamed to
-- Cafe stays what it is, and they get no second one with that name. Someone
-- with 30 types, the most allowed, gets nothing. Run again, it finds everyone
-- done and changes nothing. A place saved as Food before this stays there.
UPDATE "travel_activity_types" SET "builtin" = 'cafe' WHERE "id" IN (
  SELECT DISTINCT ON (own."owner_user_id") own."id"
  FROM "travel_activity_types" own
  WHERE own."builtin" IS NULL
    AND lower(btrim(own."name")) IN ('cafe', 'café')
    AND NOT EXISTS (
      SELECT 1 FROM "travel_activity_types" has
      WHERE has."owner_user_id" = own."owner_user_id" AND has."builtin" = 'cafe'
    )
  ORDER BY own."owner_user_id", own."position", own."id"
);
-- Just after Restaurant, or before Other for somebody who removed it. The ones
-- under it move down one.
WITH "getting" AS (
  SELECT type."owner_user_id",
    coalesce(min(type."position") FILTER (WHERE type."builtin" = 'food') + 1, min(type."position") FILTER (WHERE type."builtin" = 'other')) AS "at"
  FROM "travel_activity_types" type
  WHERE type."builtin" IN ('food', 'other')
    AND NOT EXISTS (
      SELECT 1 FROM "travel_activity_types" has
      WHERE has."owner_user_id" = type."owner_user_id"
        AND (has."builtin" = 'cafe' OR lower(btrim(has."name")) IN ('cafe', 'café'))
    )
    AND (SELECT count(*) FROM "travel_activity_types" own WHERE own."owner_user_id" = type."owner_user_id") < 30
  GROUP BY type."owner_user_id"
), "moved" AS (
  UPDATE "travel_activity_types" type SET "position" = type."position" + 1
  FROM "getting"
  WHERE type."owner_user_id" = "getting"."owner_user_id" AND type."position" >= "getting"."at"
)
INSERT INTO "travel_activity_types" ("id", "owner_user_id", "name", "icon", "color", "builtin", "position")
SELECT gen_random_uuid()::text, "owner_user_id", 'Cafe', 'coffee', 'amber', 'cafe', "at" FROM "getting";
