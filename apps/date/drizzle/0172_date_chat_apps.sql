-- Chats outside the dating app (task "features/12", parts 4 to 62; Tyler,
-- 24 Dec 2026). The chats themselves are 0171.

-- Part 4: the chat apps on the phone and their versions, the app its texts are
-- in, and what the Date app on it can do now.
ALTER TABLE "date_phones"
  ADD COLUMN "chat_app_versions" jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN "sms_package" varchar(120) NOT NULL DEFAULT '',
  ADD COLUMN "can" jsonb NOT NULL DEFAULT '[]';

-- Part 6: a chat app writes to no lead until the member's test message was read
-- back there. "version_checked" is the version whose buttons were last found.
ALTER TABLE "date_accounts"
  ADD COLUMN "version_checked" varchar(60) NOT NULL DEFAULT '',
  ADD COLUMN "tested_at" timestamptz,
  ADD COLUMN "test_address" varchar(80) NOT NULL DEFAULT '';

ALTER TABLE "date_chats"
  -- Part 14: when the phone saved them as a contact.
  ADD COLUMN "contact_saved_at" timestamptz,
  -- Part 15: when their number was first looked up there, and when it was not on the app.
  ADD COLUMN "looked_up_at" timestamptz,
  ADD COLUMN "unreachable_at" timestamptz,
  -- Part 16: their name and picture as the chat app shows them, and whether the picture is one of their card's.
  ADD COLUMN "shown_name" varchar(160) NOT NULL DEFAULT '',
  ADD COLUMN "shown_photo_id" varchar(36),
  ADD COLUMN "shown_photo_same" boolean,
  ADD COLUMN "blocked_at" timestamptz,
  -- Part 23: the member answered on their own phone, so the AI writes nothing here until then.
  ADD COLUMN "ai_quiet_until" timestamptz,
  -- Part 62: a first message on Instagram waits under Requests.
  ADD COLUMN "waits_for_accept" boolean NOT NULL DEFAULT false;

ALTER TABLE "date_matches"
  -- Parts 11 to 13: the move, suggested once, or wanted by them before a yes.
  ADD COLUMN "move_suggested_at" timestamptz,
  ADD COLUMN "wants_move_at" timestamptz,
  ADD COLUMN "wants_move_line" text NOT NULL DEFAULT '',
  ADD COLUMN "stay_here_at" timestamptz,
  -- Their username per chat app, as they wrote it.
  ADD COLUMN "their_usernames" jsonb NOT NULL DEFAULT '{}',
  -- Part 23, for the dating app's own chat.
  ADD COLUMN "ai_quiet_until" timestamptz,
  -- Part 26: where they said they live, and the member's own pick over it.
  ADD COLUMN "zone_said" varchar(64) NOT NULL DEFAULT '',
  ADD COLUMN "zone_picked" varchar(64) NOT NULL DEFAULT '',
  -- Parts 32, 42: the draft in English when it is in another language, and why the AI wrote it.
  ADD COLUMN "draft_english" text NOT NULL DEFAULT '',
  ADD COLUMN "draft_why" varchar(300) NOT NULL DEFAULT '',
  -- Parts 36, 38: jokes the two share, and what they have coming up.
  ADD COLUMN "jokes" jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN "coming_up" jsonb NOT NULL DEFAULT '[]',
  -- Part 43: the summary of a long chat's older messages, and how many it covers.
  ADD COLUMN "chat_summary" text NOT NULL DEFAULT '',
  ADD COLUMN "summary_covers" integer NOT NULL DEFAULT 0,
  -- Parts 45, 46: they suggested meeting, or want another day.
  ADD COLUMN "asked_out_at" timestamptz,
  ADD COLUMN "asked_out_line" text NOT NULL DEFAULT '',
  ADD COLUMN "other_day_at" timestamptz,
  ADD COLUMN "other_day_line" text NOT NULL DEFAULT '',
  -- Part 31: when the AI last started a message nobody asked for. One between two of theirs.
  ADD COLUMN "unasked_at" timestamptz,
  -- Parts 47, 49: the day the warm note before a date was written for, and what was written after one that went well.
  ADD COLUMN "warm_day" varchar(10) NOT NULL DEFAULT '',
  ADD COLUMN "after_date_at" timestamptz,
  ADD COLUMN "second_date_at" timestamptz,
  -- Parts 51 to 53: the place's map link, questions to ask in person, and what the member noted after.
  ADD COLUMN "date_map" text NOT NULL DEFAULT '',
  ADD COLUMN "brief_questions" jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN "date_note" text NOT NULL DEFAULT '',
  -- Part 54: Catch me up, and the message it was written for.
  ADD COLUMN "catch_up" jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN "catch_up_for" varchar(36);

ALTER TABLE "date_messages"
  -- Parts 28, 29: a message waiting for its time, and one held because they wrote first.
  ADD COLUMN "send_at" timestamptz,
  ADD COLUMN "held_at" timestamptz,
  -- Several messages sent one after another, by Send drafts or as short bursts.
  ADD COLUMN "batch_id" varchar(36),
  -- The draft it was sent from, for the ten seconds with Undo.
  ADD COLUMN "undo" jsonb,
  -- Parts 32, 41: the message in English, and what it meant.
  ADD COLUMN "english" text NOT NULL DEFAULT '',
  ADD COLUMN "meaning" text NOT NULL DEFAULT '',
  -- Parts 37, 59: the photo in it.
  ADD COLUMN "photo_id" varchar(36),
  -- Part 30, 40, 58: taken back, our reaction to it, and "Seen 9:16 PM" as the app says it.
  ADD COLUMN "taken_back_at" timestamptz,
  ADD COLUMN "reaction" varchar(16) NOT NULL DEFAULT '',
  ADD COLUMN "seen_words" varchar(60) NOT NULL DEFAULT '';
CREATE INDEX "ix_date_messages_send_at" ON "date_messages" ("send_at") WHERE "send_at" IS NOT NULL;

-- Part 14: an unknown sender who may be a lead. Asked about only while a lead was
-- given that app's number. "Not a lead" deletes the name and the words and keeps
-- the scrambled mark, so the sender is never asked about again.
CREATE TABLE "date_strangers" (
  "id" varchar(36) PRIMARY KEY,
  "account_id" varchar(36) NOT NULL REFERENCES "date_accounts"("id") ON DELETE CASCADE,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "sender_mark" varchar(64) NOT NULL,
  "sender" varchar(160) NOT NULL DEFAULT '',
  "words" text NOT NULL DEFAULT '',
  "not_a_lead_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX "ux_date_strangers_sender" ON "date_strangers" ("account_id", "sender_mark");
CREATE INDEX "ix_date_strangers_member" ON "date_strangers" ("user_id", "workspace_id");

-- Part 61: somebody the member had Date forget. Nothing readable: the name
-- scrambled with the server's key, and the picture's fingerprint.
CREATE TABLE "date_forgotten" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "app" varchar(10) NOT NULL,
  "name_mark" varchar(64) NOT NULL,
  "picture_mark" varchar(16) NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "ix_date_forgotten_member" ON "date_forgotten" ("user_id", "workspace_id", "name_mark");
