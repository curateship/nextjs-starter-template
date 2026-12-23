-- The same person on two apps (task "features/09-one-dashboard-for-all-apps",
-- part 15; Tyler, 23 Dec 2026: "One row after you confirm"). Date never joins
-- two people by itself: a card whose person was met on another app names the
-- other card, and the member says whether they are the same.

-- The card on the other app that "met on another app" is about.
ALTER TABLE "date_profiles"
  ADD COLUMN "seen_on_profile_id" varchar(36) REFERENCES "date_profiles"("id") ON DELETE SET NULL;

-- Cards flagged before this kept only the other account. The other card is
-- found again by its name, when exactly one there has it.
UPDATE "date_profiles" c SET "seen_on_profile_id" = found."id"
FROM (
  SELECT c2."id" AS card, min(o."id") AS "id"
  FROM "date_profiles" c2
  JOIN "date_profiles" o ON o."account_id" = c2."seen_on_account_id"
    AND lower(trim(o."name")) = lower(trim(c2."name")) AND o."sample" = c2."sample"
  WHERE c2."seen_on_outcome" IS NOT NULL
  GROUP BY c2."id"
  HAVING count(*) = 1
) found
WHERE c."id" = found.card;

-- What the member said about two cards: the same person, or not. No row is
-- not asked yet. A card that goes takes its answers along, so the other
-- app's half is a row of its own again.
CREATE TABLE "date_same_people" (
  "profile_a" varchar(36) NOT NULL REFERENCES "date_profiles"("id") ON DELETE CASCADE,
  "profile_b" varchar(36) NOT NULL REFERENCES "date_profiles"("id") ON DELETE CASCADE,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "same" boolean NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("profile_a", "profile_b"),
  CHECK ("profile_a" <> "profile_b")
);
CREATE INDEX "ix_date_same_people_b" ON "date_same_people" ("profile_b");
CREATE INDEX "ix_date_same_people_member" ON "date_same_people" ("user_id", "workspace_id");
