-- Festival pages (task events/38): one page that gathers many events.
--
-- A festival has no dates of its own, because they come from its events. An
-- event is in one festival at most, so the link is a column on the event. It
-- empties itself when the festival is deleted, which leaves the event as it
-- was.
CREATE TABLE IF NOT EXISTS "event_festivals" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "title" varchar(200) NOT NULL,
  "slug" varchar(160) NOT NULL,
  "summary" varchar(300) DEFAULT '' NOT NULL,
  "body" text DEFAULT '' NOT NULL,
  "cover_image" varchar(600) DEFAULT '' NOT NULL,
  "status" varchar(20) DEFAULT 'draft' NOT NULL,
  "featured" boolean DEFAULT false NOT NULL,
  "published_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "event_festivals_status_check" CHECK ("status" IN ('draft', 'published')),
  CONSTRAINT "event_festivals_published_at_check"
    CHECK ("status" <> 'published' OR "published_at" IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS "ux_event_festivals_workspace_slug"
  ON "event_festivals" ("workspace_id", "slug");

ALTER TABLE "events" ADD COLUMN IF NOT EXISTS "festival_id" varchar(36)
  REFERENCES "event_festivals"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "ix_events_festival" ON "events" ("festival_id");

-- A renamed festival forwards from its old address, as an event does. Comes
-- after 0182_cms_category_old_addresses.sql, which last wrote this check.
ALTER TABLE "old_addresses" DROP CONSTRAINT IF EXISTS "old_addresses_kind_check";
ALTER TABLE "old_addresses" ADD CONSTRAINT "old_addresses_kind_check"
  CHECK ("kind" IN ('listing', 'event', 'post', 'promotion', 'guide', 'job', 'property', 'category', 'festival'));
