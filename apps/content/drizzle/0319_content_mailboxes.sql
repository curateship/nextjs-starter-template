-- Making an email in a browser profile, and reading its mailbox there
-- (workspace/docs/account-emails.md, workspace/docs/mailbox-inbox.md; task
-- workspace/tasks/Emails/02-make-and-manage-emails.md). Tyler, 22 Dec 2026:
-- "the email creation and social creation must be consistence with its IP".

-- Where an email was made. The names and the address are copied, so a profile
-- or a proxy deleted later still reads right. "made_at" is empty on every
-- email made before this, and on every one typed in by hand.
ALTER TABLE "promo_emails" ADD COLUMN IF NOT EXISTS "made_at" timestamptz;
ALTER TABLE "promo_emails" ADD COLUMN IF NOT EXISTS "made_profile_id" varchar(36) REFERENCES "promo_profiles"("id") ON DELETE SET NULL;
ALTER TABLE "promo_emails" ADD COLUMN IF NOT EXISTS "made_profile_name" text NOT NULL DEFAULT '';
ALTER TABLE "promo_emails" ADD COLUMN IF NOT EXISTS "made_proxy_id" varchar(36) REFERENCES "promo_proxies"("id") ON DELETE SET NULL;
ALTER TABLE "promo_emails" ADD COLUMN IF NOT EXISTS "made_proxy_name" text NOT NULL DEFAULT '';
ALTER TABLE "promo_emails" ADD COLUMN IF NOT EXISTS "made_proxy_ip" varchar(45) NOT NULL DEFAULT '';
ALTER TABLE "promo_emails" ADD COLUMN IF NOT EXISTS "made_proxy_country" varchar(2) NOT NULL DEFAULT '';
-- The last mailbox read that worked, the last one asked for, and why the last one failed.
ALTER TABLE "promo_emails" ADD COLUMN IF NOT EXISTS "mail_read_at" timestamptz;
ALTER TABLE "promo_emails" ADD COLUMN IF NOT EXISTS "mail_asked_at" timestamptz;
ALTER TABLE "promo_emails" ADD COLUMN IF NOT EXISTS "mail_error" text NOT NULL DEFAULT '';
-- Google's or Microsoft's own last warning. At risk for 7 days from here.
ALTER TABLE "promo_emails" ADD COLUMN IF NOT EXISTS "warned_at" timestamptz;
CREATE INDEX IF NOT EXISTS "ix_promo_emails_made_profile" ON "promo_emails" ("made_profile_id");

-- Something a person is doing for an email in a profile's browser: signing up
-- for a new one, changing its password, or setting its recovery. It fills the
-- strip over the browser and outlives a reload.
CREATE TABLE IF NOT EXISTS "promo_email_tasks" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "kind" varchar(20) NOT NULL,
  "profile_id" varchar(36) NOT NULL REFERENCES "promo_profiles"("id") ON DELETE CASCADE,
  "email_id" varchar(36) REFERENCES "promo_emails"("id") ON DELETE CASCADE,
  "provider" varchar(10) NOT NULL,
  "network" varchar(20) NOT NULL DEFAULT '',
  "state" varchar(20) NOT NULL,
  "password_encrypted" text NOT NULL DEFAULT '',
  "number_id" varchar(36) REFERENCES "promo_phone_numbers"("id") ON DELETE SET NULL,
  "proxy_id" varchar(36) REFERENCES "promo_proxies"("id") ON DELETE SET NULL,
  "proxy_name" text NOT NULL DEFAULT '',
  "proxy_ip" varchar(45) NOT NULL DEFAULT '',
  "proxy_country" varchar(2) NOT NULL DEFAULT '',
  "notes" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "found_address" varchar(254) NOT NULL DEFAULT '',
  "found_phone" varchar(40) NOT NULL DEFAULT '',
  "read_at" timestamptz,
  "error" text NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
-- One at a time in a profile: two would fight over the same browser. A row is
-- deleted when it is finished or dropped, so no password is left in one.
CREATE UNIQUE INDEX IF NOT EXISTS "ux_promo_email_tasks_profile" ON "promo_email_tasks" ("profile_id");

-- The newest 50 messages of each mailbox's last read, replaced by the next one.
-- No message's full text is ever kept.
CREATE TABLE IF NOT EXISTS "promo_mail_rows" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "email_id" varchar(36) NOT NULL REFERENCES "promo_emails"("id") ON DELETE CASCADE,
  "message_key" varchar(300) NOT NULL,
  "position" integer NOT NULL DEFAULT 0,
  "sender_name" text NOT NULL DEFAULT '',
  "sender_address" varchar(254) NOT NULL DEFAULT '',
  "subject" text NOT NULL DEFAULT '',
  "preview" text NOT NULL DEFAULT '',
  "unread" boolean NOT NULL DEFAULT false,
  "received_at" timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_promo_mail_rows_key" ON "promo_mail_rows" ("email_id", "message_key");

-- What a read found: a code, a confirm link, a ban email, the provider's own
-- warning, or a welcome email. One row per message and kind, so a message
-- read every day is acted on once.
CREATE TABLE IF NOT EXISTS "promo_mail_findings" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "email_id" varchar(36) NOT NULL REFERENCES "promo_emails"("id") ON DELETE CASCADE,
  "account_id" varchar(36) REFERENCES "promo_accounts"("id") ON DELETE SET NULL,
  "message_key" varchar(300) NOT NULL,
  "kind" varchar(20) NOT NULL,
  "network" varchar(20) NOT NULL DEFAULT '',
  "state" varchar(20) NOT NULL DEFAULT 'waiting',
  "sender_address" varchar(254) NOT NULL DEFAULT '',
  "subject" text NOT NULL DEFAULT '',
  "words" text NOT NULL DEFAULT '',
  "error" text NOT NULL DEFAULT '',
  "code_encrypted" text NOT NULL DEFAULT '',
  "received_at" timestamptz NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_promo_mail_findings_message" ON "promo_mail_findings" ("email_id", "message_key", "kind");
CREATE INDEX IF NOT EXISTS "ix_promo_mail_findings_user" ON "promo_mail_findings" ("user_id", "received_at" DESC);

-- What the browser program answers a page that is waiting: an opened message,
-- a search, or whether something was typed. Encrypted, deleted the moment the
-- page has it, and by the upkeep after ten minutes if it never asks.
CREATE TABLE IF NOT EXISTS "promo_mail_answers" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "status" varchar(10) NOT NULL DEFAULT 'waiting',
  "answer_encrypted" text NOT NULL DEFAULT '',
  "error" text NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now()
);

-- A ban question that came from an email, not from a phone's screen. The rack
-- is only ever taught the screens.
ALTER TABLE "promo_ban_phrases" ADD COLUMN IF NOT EXISTS "source" varchar(10) NOT NULL DEFAULT 'screen';
ALTER TABLE "promo_ban_phrases" ADD COLUMN IF NOT EXISTS "email_id" varchar(36) REFERENCES "promo_emails"("id") ON DELETE SET NULL;
