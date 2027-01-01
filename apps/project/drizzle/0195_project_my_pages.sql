-- An employee's own page at the left of My dashboard: its words and "/" blocks,
-- whether it is locked, and its cover (Shell look, part 41, 1 Jan 2027). One
-- row per person, made by their first change. No row, or an empty "notes",
-- shows the cards that panel always had, so nobody's page changes until they
-- change it. Only adds, and no other table is touched.
CREATE TABLE IF NOT EXISTS "project_my_pages" (
  "user_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
  "notes" text NOT NULL DEFAULT '',
  "notes_locked" boolean NOT NULL DEFAULT false,
  "cover_url" text DEFAULT 'sky',
  "cover_images" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "updated_at" timestamp with time zone NOT NULL
);
