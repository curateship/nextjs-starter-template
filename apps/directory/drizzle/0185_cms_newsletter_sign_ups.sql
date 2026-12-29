-- The newsletter sign-up box (task posts/01, Part 17). A row is an email
-- somebody typed. Nobody is on the site's list until the link in the message
-- to that email is clicked, and only then do they join People.
CREATE TABLE IF NOT EXISTS "newsletter_sign_ups" (
  "id" varchar(36) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "email" varchar(255) NOT NULL,
  -- Where the box was, in words an admin reads on the person's page.
  "source" varchar(255) NOT NULL DEFAULT '',
  "token_hash" varchar(64) NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "confirmed_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "ux_newsletter_sign_ups_token" ON "newsletter_sign_ups" ("token_hash");
CREATE INDEX IF NOT EXISTS "ix_newsletter_sign_ups_email" ON "newsletter_sign_ups" ("workspace_id", "email");
