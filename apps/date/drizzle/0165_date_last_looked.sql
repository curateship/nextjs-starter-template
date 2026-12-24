-- Since you last looked (part 26): when the member last had the Dating
-- dashboard in front of them.
ALTER TABLE "date_members" ADD COLUMN "last_looked_at" timestamptz;
