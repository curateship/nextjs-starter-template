-- A seventh built-in activity type, Work, for everyone who already has types
-- (Travel features 9, part 9; Tyler, 27 Dec 2026: "Add a new type called
-- "Work""). A new person gets it with the others from DEFAULT_TYPES in
-- src/lib/travel/activity-types.ts.
--
-- Someone with a type of their own called Work, in any capitals, keeps it with
-- its icon and colour, and it becomes the built-in one: their first, if they
-- have two. A built-in type they renamed to Work stays what it is, and they get
-- no second one with that name. Someone with 30 types, the most allowed, gets
-- nothing. Run again, it finds everyone done and changes nothing.
UPDATE "travel_activity_types" SET "builtin" = 'work' WHERE "id" IN (
  SELECT DISTINCT ON (own."owner_user_id") own."id"
  FROM "travel_activity_types" own
  WHERE own."builtin" IS NULL
    AND lower(btrim(own."name")) = 'work'
    AND NOT EXISTS (
      SELECT 1 FROM "travel_activity_types" has
      WHERE has."owner_user_id" = own."owner_user_id" AND has."builtin" = 'work'
    )
  ORDER BY own."owner_user_id", own."position", own."id"
);
-- Just before Other, which moves down one.
WITH "getting" AS (
  SELECT other."owner_user_id", min(other."position") AS "at"
  FROM "travel_activity_types" other
  WHERE other."builtin" = 'other'
    AND NOT EXISTS (
      SELECT 1 FROM "travel_activity_types" has
      WHERE has."owner_user_id" = other."owner_user_id"
        AND (has."builtin" = 'work' OR lower(btrim(has."name")) = 'work')
    )
    AND (SELECT count(*) FROM "travel_activity_types" own WHERE own."owner_user_id" = other."owner_user_id") < 30
  GROUP BY other."owner_user_id"
), "moved" AS (
  UPDATE "travel_activity_types" type SET "position" = type."position" + 1
  FROM "getting"
  WHERE type."owner_user_id" = "getting"."owner_user_id" AND type."position" >= "getting"."at"
)
INSERT INTO "travel_activity_types" ("id", "owner_user_id", "name", "icon", "color", "builtin", "position")
SELECT gen_random_uuid()::text, "owner_user_id", 'Work', 'briefcase', 'pink', 'work', "at" FROM "getting";
