-- What stopped swiping this week (part 33): one row each time an app's swiping
-- stopped, with why, and when it next started. Rows older than 30 days are
-- deleted by the daily pass.
CREATE TABLE "date_stops" (
  "id" varchar(36) PRIMARY KEY,
  "account_id" varchar(36) NOT NULL REFERENCES "date_accounts"("id") ON DELETE CASCADE,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "why" text NOT NULL,
  "stopped_at" timestamptz NOT NULL,
  "started_at" timestamptz
);
CREATE INDEX "ix_date_stops_account" ON "date_stops" ("account_id", "stopped_at" DESC);
