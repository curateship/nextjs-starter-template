-- "It's them" on the warning about a lead's number, name or picture in a chat
-- app (task "features/13", part 6). It keeps what was on screen when the
-- member said so, so a different number, name or picture warns again.
ALTER TABLE "date_chats"
  ADD COLUMN "its_them" jsonb;
