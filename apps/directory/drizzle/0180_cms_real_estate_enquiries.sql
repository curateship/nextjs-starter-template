-- Real estate: enquiries, open houses, viewing times with their bookings, and
-- rental applications with their files (task real-estate/01, Parts 32 to 38).

-- Somebody who asked about a property. Deleted 90 days after the property
-- ends, and the property keeps only the number.
CREATE TABLE IF NOT EXISTS "real_estate_enquiries" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "property_id" varchar(36) NOT NULL REFERENCES "real_estate_properties"("id") ON DELETE CASCADE,
  "user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "name" varchar(120) NOT NULL,
  "email" varchar(255) NOT NULL,
  "message" varchar(3000) NOT NULL,
  "unit_name" varchar(60) NOT NULL DEFAULT '',
  "wants_viewing" boolean NOT NULL DEFAULT false,
  "stage" varchar(20) NOT NULL DEFAULT 'new',
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "real_estate_enquiries_stage_check" CHECK ("stage" IN ('new', 'replied', 'viewing_booked', 'done'))
);
CREATE INDEX IF NOT EXISTS "ix_real_estate_enquiries_workspace_created" ON "real_estate_enquiries" ("workspace_id", "created_at");
CREATE INDEX IF NOT EXISTS "ix_real_estate_enquiries_property" ON "real_estate_enquiries" ("property_id");
CREATE INDEX IF NOT EXISTS "ix_real_estate_enquiries_user" ON "real_estate_enquiries" ("user_id") WHERE "user_id" IS NOT NULL;

-- An open house: a day with a start and an end, on the site's own clock, as
-- events store theirs.
CREATE TABLE IF NOT EXISTS "real_estate_open_houses" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "property_id" varchar(36) NOT NULL REFERENCES "real_estate_properties"("id") ON DELETE CASCADE,
  "day" date NOT NULL,
  "starts" time NOT NULL,
  "ends" time NOT NULL,
  CONSTRAINT "real_estate_open_houses_times_check" CHECK ("ends" > "starts")
);
CREATE INDEX IF NOT EXISTS "ix_real_estate_open_houses_property" ON "real_estate_open_houses" ("property_id", "day");
CREATE INDEX IF NOT EXISTS "ix_real_estate_open_houses_workspace_day" ON "real_estate_open_houses" ("workspace_id", "day");

-- A time a visitor can book to see a property.
CREATE TABLE IF NOT EXISTS "real_estate_viewing_times" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "property_id" varchar(36) NOT NULL REFERENCES "real_estate_properties"("id") ON DELETE CASCADE,
  "day" date NOT NULL,
  "starts" time NOT NULL,
  "minutes" integer NOT NULL DEFAULT 30,
  "places" integer NOT NULL DEFAULT 1,
  "created_at" timestamp with time zone NOT NULL,
  CONSTRAINT "real_estate_viewing_times_minutes_check" CHECK ("minutes" BETWEEN 5 AND 480),
  CONSTRAINT "real_estate_viewing_times_places_check" CHECK ("places" BETWEEN 1 AND 50)
);
CREATE INDEX IF NOT EXISTS "ix_real_estate_viewing_times_property" ON "real_estate_viewing_times" ("property_id", "day", "starts");

-- One booking of a viewing time. The link in the visitor's email cancels it.
-- The link is signed, so nothing of it is stored.
CREATE TABLE IF NOT EXISTS "real_estate_viewing_bookings" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "property_id" varchar(36) NOT NULL REFERENCES "real_estate_properties"("id") ON DELETE CASCADE,
  "time_id" varchar(36) NOT NULL REFERENCES "real_estate_viewing_times"("id") ON DELETE CASCADE,
  "user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "name" varchar(120) NOT NULL,
  "email" varchar(255) NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_real_estate_viewing_bookings_time_email" ON "real_estate_viewing_bookings" ("time_id", "email");
CREATE INDEX IF NOT EXISTS "ix_real_estate_viewing_bookings_workspace" ON "real_estate_viewing_bookings" ("workspace_id", "created_at");
CREATE INDEX IF NOT EXISTS "ix_real_estate_viewing_bookings_property" ON "real_estate_viewing_bookings" ("property_id");

-- Somebody who applied to rent. The row and its files are deleted 30 days
-- after the property ends, and the property keeps only the number.
CREATE TABLE IF NOT EXISTS "real_estate_applications" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "property_id" varchar(36) NOT NULL REFERENCES "real_estate_properties"("id") ON DELETE CASCADE,
  "user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "name" varchar(120) NOT NULL,
  "email" varchar(255) NOT NULL,
  "phone" varchar(40) NOT NULL,
  "move_in" date NOT NULL,
  "people" integer NOT NULL,
  "rented_before" varchar(2000) NOT NULL DEFAULT '',
  "references_text" varchar(2000) NOT NULL DEFAULT '',
  "credit_check_ok" boolean NOT NULL DEFAULT false,
  "income" varchar(120) NOT NULL DEFAULT '',
  "stage" varchar(20) NOT NULL DEFAULT 'new',
  "refusal_sent_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "real_estate_applications_stage_check" CHECK ("stage" IN ('new', 'contacted', 'accepted', 'not_going_ahead')),
  CONSTRAINT "real_estate_applications_people_check" CHECK ("people" BETWEEN 1 AND 20)
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_real_estate_applications_property_email" ON "real_estate_applications" ("property_id", "email");
CREATE INDEX IF NOT EXISTS "ix_real_estate_applications_workspace_created" ON "real_estate_applications" ("workspace_id", "created_at");

-- An application's files, kept encrypted in the site's storage.
CREATE TABLE IF NOT EXISTS "real_estate_application_files" (
  "id" varchar(36) PRIMARY KEY,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "application_id" varchar(36) NOT NULL REFERENCES "real_estate_applications"("id") ON DELETE CASCADE,
  "path" varchar(300) NOT NULL UNIQUE,
  "name" varchar(160) NOT NULL,
  "type" varchar(100) NOT NULL,
  "size" integer NOT NULL
);
CREATE INDEX IF NOT EXISTS "ix_real_estate_application_files_application" ON "real_estate_application_files" ("application_id");

-- A deleted application, property, listing or site takes its files' rows by
-- cascade, and no code is told. So the database remembers each file, in the
-- queue résumés already use, and the background pass deletes it from storage.
CREATE OR REPLACE FUNCTION "queue_real_estate_file_delete"() RETURNS trigger AS $$
BEGIN
  INSERT INTO "job_files_to_delete" ("path") VALUES (OLD."path")
  ON CONFLICT ("path") DO NOTHING;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS "real_estate_application_files_delete" ON "real_estate_application_files";
CREATE TRIGGER "real_estate_application_files_delete"
  AFTER DELETE ON "real_estate_application_files"
  FOR EACH ROW EXECUTE FUNCTION "queue_real_estate_file_delete"();

-- Whether a rental takes applications, and how many enquiries, bookings and
-- applications were deleted after their days, so the property keeps the number.
ALTER TABLE "real_estate_properties" ADD COLUMN IF NOT EXISTS "applications_on" boolean NOT NULL DEFAULT false;
ALTER TABLE "real_estate_properties" ADD COLUMN IF NOT EXISTS "enquiries_forgotten" integer NOT NULL DEFAULT 0;
ALTER TABLE "real_estate_properties" ADD COLUMN IF NOT EXISTS "viewings_forgotten" integer NOT NULL DEFAULT 0;
ALTER TABLE "real_estate_properties" ADD COLUMN IF NOT EXISTS "applications_forgotten" integer NOT NULL DEFAULT 0;
ALTER TABLE "real_estate_properties" DROP CONSTRAINT IF EXISTS "real_estate_applications_on_check";
ALTER TABLE "real_estate_properties" ADD CONSTRAINT "real_estate_applications_on_check" CHECK (NOT "applications_on" OR "deal" = 'rent');
