-- Where a Directory notice in the bell goes when it is clicked (task
-- directory/52, Part 6). The notice itself is the shell's own row and carries
-- its words; this is the one thing the shell has no column for.
CREATE TABLE IF NOT EXISTS "directory_notice_links" (
  "notice_id" varchar(36) PRIMARY KEY REFERENCES "notifications"("id") ON DELETE CASCADE,
  "href" varchar(500) NOT NULL
);
