-- The walk scan (review-list.md): what the background worker measured in one
-- file, half a second at a time, for the Review list's finders. One row per
-- file, queued by itself for videos over 5 minutes once their smooth copy is
-- ready, and by Scan in the Review list for any other. Deleting the file
-- removes its row. The finders work from `metrics` with the settings of the
-- moment, so a changed setting needs no new scan.
CREATE TABLE IF NOT EXISTS "video_media_scans" (
  "media_id" varchar(36) PRIMARY KEY REFERENCES "media" ("id") ON DELETE CASCADE,
  -- queued -> generating -> ready, or error once the attempts are spent.
  "status" varchar(20) NOT NULL,
  "metrics" jsonb,
  "error" text,
  "attempts" integer NOT NULL DEFAULT 0,
  "lease_token" varchar(36),
  "lease_expires_at" timestamptz,
  "generated_at" timestamptz,
  "created_at" timestamptz NOT NULL,
  "updated_at" timestamptz NOT NULL,
  CONSTRAINT "video_media_scans_status_check"
    CHECK ("status" in ('queued', 'generating', 'ready', 'error')),
  CONSTRAINT "video_media_scans_ready_check"
    CHECK ("status" <> 'ready' OR "metrics" IS NOT NULL),
  CONSTRAINT "video_media_scans_attempts_check" CHECK ("attempts" >= 0)
);

CREATE INDEX IF NOT EXISTS "ix_video_media_scans_status_created"
  ON "video_media_scans" ("status", "created_at");
