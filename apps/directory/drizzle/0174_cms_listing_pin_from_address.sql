-- A listing's map pin fills in from its street address, the way an event's
-- does. `located_for` is the address that was last looked up with Google, so
-- the same address is never paid for twice. A pin with it empty was placed by
-- hand and is never moved, which is every pin here today.
ALTER TABLE "directory_listings" ADD COLUMN IF NOT EXISTS "located_for" varchar(300);
