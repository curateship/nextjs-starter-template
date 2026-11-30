-- The Emails dashboard (workspace/tasks/Emails/01-emails-dashboard.md; Tyler,
-- 29 Nov 2026: "Add an dashboard called "Emails" this dashboard list all the
-- emails that connect to what accounts, wether this email connects to certain
-- acconts that are banned"). Every email address accounts sign up with, which
-- accounts use it, and the email copied onto each ban.
--
-- Additions only. Nothing stored is renamed or dropped.

-- Folders and labels for emails (part 16), apart from the profiles' own.
CREATE TABLE IF NOT EXISTS "promo_email_folders" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" varchar(120) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_promo_email_folders_user_name" ON "promo_email_folders" ("user_id", lower("name"));

CREATE TABLE IF NOT EXISTS "promo_email_labels" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" varchar(120) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_promo_email_labels_user_name" ON "promo_email_labels" ("user_id", lower("name"));

-- One row per mailbox (part 1). "address" is as first typed or read;
-- "mailbox" is the one compared: lower case, and for Gmail without dots or
-- anything after a +, so a.b+x@gmail.com and ab@gmail.com are one row.
CREATE TABLE IF NOT EXISTS "promo_emails" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "address" varchar(254) NOT NULL,
  "mailbox" varchar(254) NOT NULL,
  -- When a person marked the mailbox shut by its provider (part 6).
  "disabled_at" timestamptz,
  -- Its recovery email and phone, '' for none (part 7).
  "recovery_email" varchar(254) NOT NULL DEFAULT '',
  "recovery_phone" varchar(40) NOT NULL DEFAULT '',
  -- Encrypted with the server's key, '' for none (part 8).
  "password_encrypted" text NOT NULL DEFAULT '',
  "totp_secret_encrypted" text NOT NULL DEFAULT '',
  -- Two letters, from the proxy of the first account that used it (part 17).
  "country" varchar(2) NOT NULL DEFAULT '',
  "folder_id" varchar(36) REFERENCES "promo_email_folders"("id") ON DELETE SET NULL,
  "label_id" varchar(36) REFERENCES "promo_email_labels"("id") ON DELETE SET NULL,
  "tags" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_promo_emails_user_mailbox" ON "promo_emails" ("user_id", "mailbox");
CREATE INDEX IF NOT EXISTS "ix_promo_emails_user" ON "promo_emails" ("user_id", "created_at");

-- Each email's own history (part 14).
CREATE TABLE IF NOT EXISTS "promo_email_events" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "email_id" varchar(36) NOT NULL REFERENCES "promo_emails"("id") ON DELETE CASCADE,
  "kind" varchar(20) NOT NULL,
  "detail" text NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "ix_promo_email_events_email" ON "promo_email_events" ("email_id", "created_at" DESC);

-- Each browser profile the mailbox itself was seen open in (part 18).
CREATE TABLE IF NOT EXISTS "promo_email_sign_ins" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "email_id" varchar(36) NOT NULL REFERENCES "promo_emails"("id") ON DELETE CASCADE,
  "profile_id" varchar(36) NOT NULL REFERENCES "promo_profiles"("id") ON DELETE CASCADE,
  "signed_in" boolean NOT NULL DEFAULT true,
  "seen_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_promo_email_sign_ins_email_profile" ON "promo_email_sign_ins" ("email_id", "profile_id");

-- The account's email, and when the browser last read which email it is
-- signed up with (part 2). Null until one is typed or read.
ALTER TABLE "promo_accounts" ADD COLUMN IF NOT EXISTS "email_id" varchar(36) REFERENCES "promo_emails"("id") ON DELETE SET NULL;
ALTER TABLE "promo_accounts" ADD COLUMN IF NOT EXISTS "email_read_at" timestamptz;
CREATE INDEX IF NOT EXISTS "ix_promo_accounts_email" ON "promo_accounts" ("email_id");

-- The email a ban happened on, copied at that moment like the phone, proxy
-- and SIM, so changing an account's email later never moves the ban. The
-- address is kept too, for an email that is later deleted.
ALTER TABLE "promo_bans" ADD COLUMN IF NOT EXISTS "email_id" varchar(36) REFERENCES "promo_emails"("id") ON DELETE SET NULL;
ALTER TABLE "promo_bans" ADD COLUMN IF NOT EXISTS "email" varchar(254) NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS "ix_promo_bans_email" ON "promo_bans" ("email_id", "app");
