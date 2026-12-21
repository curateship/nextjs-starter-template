-- A Type for each listing, such as Restaurant or Dentist (Tyler, 21 Dec 2026:
-- "Add a new field called "Type""). Each site keeps its own list, made on the
-- Types row of the Listings dashboard. A type is a name and a colour.

CREATE TABLE IF NOT EXISTS "directory_listing_types" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "name" varchar(60) NOT NULL,
  "color" varchar(20) NOT NULL DEFAULT 'slate',
  "display_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

-- "Dentist" and "dentist" are one type.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_listing_types_workspace_name"
  ON "directory_listing_types" ("workspace_id", lower("name"));

-- Every listing here today starts with no type. Deleting a type puts its
-- listings back to none.
ALTER TABLE "directory_listings"
  ADD COLUMN IF NOT EXISTS "type_id" varchar(36)
  REFERENCES "directory_listing_types"("id") ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "ix_directory_listings_type"
  ON "directory_listings" ("type_id");
