-- An app can keep emails of its own beside the CRM's, sent by the same sender
-- (Tyler, 30 Dec 2026, Directory's Newsletters: "Shared underneath" and "Only
-- in Newsletters"). app_area names the part of the app a broadcast or a
-- template belongs to. Empty means the CRM's own, which is every one there is
-- today, so nothing already stored changes.
ALTER TABLE "broadcasts" ADD COLUMN IF NOT EXISTS "app_area" varchar(64);
ALTER TABLE "broadcast_templates" ADD COLUMN IF NOT EXISTS "app_area" varchar(64);

-- One default template for each area rather than one for the whole site.
DROP INDEX IF EXISTS "ux_broadcast_templates_default";
CREATE UNIQUE INDEX IF NOT EXISTS "ux_broadcast_templates_default"
  ON "broadcast_templates" ("workspace_id", coalesce("app_area", ''))
  WHERE "is_default";
