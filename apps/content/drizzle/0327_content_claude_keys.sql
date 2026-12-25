-- Claude's key (workspace/docs/claude-key.md, Features/18 Part 7): one key per
-- admin, for reading and saving that admin's drafts from outside the app. Only
-- its hash is kept, so the key itself can never be read back from here.
CREATE TABLE IF NOT EXISTS "content_claude_keys" (
  "user_id" varchar(36) PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "key_hash" varchar(64) NOT NULL UNIQUE,
  "made_at" timestamp with time zone NOT NULL,
  "last_used_at" timestamp with time zone
);

-- History names the version a save by Claude replaced
-- (workspace/docs/project-history.md).
ALTER TABLE "video_project_versions" DROP CONSTRAINT IF EXISTS "ck_video_project_versions_reason";
ALTER TABLE "video_project_versions" ADD CONSTRAINT "ck_video_project_versions_reason"
  CHECK ("reason" IN ('break', 'hourly', 'restore', 'claude'));
