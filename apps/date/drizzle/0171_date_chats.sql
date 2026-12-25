-- Chats outside the dating app (task "features/12-chats-outside-the-dating-app",
-- parts 1 and 2; Tyler, 24 Dec 2026: "Add a new feature for ai to continue
-- chatting outside of the dating app and into other chatting apps like
-- whatsapp, zalo, viber or text").
--
-- A chat app a member set up is a row of "date_accounts", so it has its own
-- pause, stop, phone, Rules, buttons and walks like a dating app. It is never
-- one of the apps somebody swipes on.

-- A lead's chat in one chat app. The dating app's own chat has no row here.
CREATE TABLE "date_chats" (
  "id" varchar(36) PRIMARY KEY,
  "match_id" varchar(36) NOT NULL REFERENCES "date_matches"("id") ON DELETE CASCADE,
  "account_id" varchar(36) NOT NULL REFERENCES "date_accounts"("id") ON DELETE CASCADE,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "app" varchar(10) NOT NULL,
  -- Their number, as digits with its country, or their username.
  "address" varchar(80) NOT NULL,
  "contact_name" varchar(160) NOT NULL DEFAULT '',
  "started_at" timestamptz NOT NULL DEFAULT now(),
  -- The member went back to the dating app. Theirs written here after it opens the chat again.
  "left_at" timestamptz,
  "last_read_at" timestamptz,
  "last_message_at" timestamptz,
  "needs_read" boolean NOT NULL DEFAULT false,
  "unread_count" integer NOT NULL DEFAULT 0,
  "messages_from_them" integer NOT NULL DEFAULT 0,
  "messages_from_us" integer NOT NULL DEFAULT 0,
  "notes_read_through" integer NOT NULL DEFAULT 0,
  "yes_after" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX "ux_date_chats_match_app" ON "date_chats" ("match_id", "app");
CREATE INDEX "ix_date_chats_account" ON "date_chats" ("account_id", "last_message_at" DESC);

-- A message's chat. Empty is the dating app's own, so every message kept so far stays as it is.
ALTER TABLE "date_messages" ADD COLUMN "chat_id" varchar(36) REFERENCES "date_chats"("id") ON DELETE CASCADE;
CREATE INDEX "ix_date_messages_chat" ON "date_messages" ("chat_id", "position") WHERE "chat_id" IS NOT NULL;

-- The chat a waiting draft answers. No ON DELETE: a WhatsApp draft must never
-- turn into a Tinder one because its chat went.
ALTER TABLE "date_matches" ADD COLUMN "draft_chat_id" varchar(36) REFERENCES "date_chats"("id");

-- The dating app a lead came from once that app was deleted here. The lead then belongs to its chat app's row.
ALTER TABLE "date_matches" ADD COLUMN "from_app" varchar(10);
ALTER TABLE "date_profiles" ADD COLUMN "from_app" varchar(10);
