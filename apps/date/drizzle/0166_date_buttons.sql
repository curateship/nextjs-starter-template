-- Fix a missing button by clicking it (part 32). One row per app and button.
-- While a button can't be found, the screen it was looked for on: its picture
-- and its boxes. Once the member clicked the right box, that box's own label,
-- which is tried before the ones in the code.
CREATE TABLE "date_buttons" (
  "account_id" varchar(36) NOT NULL REFERENCES "date_accounts"("id") ON DELETE CASCADE,
  "button" varchar(30) NOT NULL,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "missing_at" timestamptz,
  "picture_id" varchar(36),
  "screen" jsonb,
  "learned" jsonb,
  "learned_at" timestamptz,
  PRIMARY KEY ("account_id", "button")
);
