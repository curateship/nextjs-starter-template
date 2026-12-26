-- Countries a person marked by hand on the World map: been, for a trip from
-- before Travel, or want to go (Travel features 8, part 4). One mark per
-- person and country; Clear deletes the row.
CREATE TABLE IF NOT EXISTS "travel_country_marks" (
  "owner_user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "country" varchar(2) NOT NULL,
  "mark" varchar(8) NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  PRIMARY KEY ("owner_user_id", "country")
);
