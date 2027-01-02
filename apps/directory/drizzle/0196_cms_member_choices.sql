-- What a member chose about themselves on one site (task directory/52): their
-- name and photo on the public page of their saved lists (Part 40), and the
-- emails about deals at the places they follow (Part 8). No row means neither
-- was ever touched: no name on the page, and the emails on.
CREATE TABLE IF NOT EXISTS "directory_member_choices" (
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name_on_lists" boolean NOT NULL DEFAULT false,
  "follow_mail" boolean NOT NULL DEFAULT true,
  PRIMARY KEY ("workspace_id", "user_id")
);
