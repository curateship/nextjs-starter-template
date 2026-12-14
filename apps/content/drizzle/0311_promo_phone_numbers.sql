-- Phone numbers for texted codes (workspace/docs/phone-numbers.md, task
-- workspace/tasks/Numbers/01-texted-code-numbers.md). Tyler, 14 Dec 2026:
-- "this person's app has a OTP SMS feature that we dont need a phone number to
-- pass verification", then the build: a Get a number box for throwaway
-- accounts, with numbers from TextVerified (US) and SMSPool (other countries).

-- One row per real number. The services hand a number to buyer after buyer,
-- so a number bought again comes back to its old row and its old bans.
CREATE TABLE IF NOT EXISTS "promo_phone_numbers" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "digits" varchar(20) NOT NULL,
  "country" varchar(2) NOT NULL,
  "service" varchar(12) NOT NULL,
  "external_id" varchar(80) NOT NULL,
  "kind" varchar(10) NOT NULL,
  "status" varchar(12) NOT NULL,
  "apps" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "cost_cents" integer NOT NULL DEFAULT 0,
  "ends_at" timestamptz,
  "renewing" boolean NOT NULL DEFAULT false,
  "last_code" varchar(12) NOT NULL DEFAULT '',
  "last_code_at" timestamptz,
  "last_sms_id" varchar(80) NOT NULL DEFAULT '',
  "code_typed_to" varchar(10) NOT NULL DEFAULT '',
  "read_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_promo_phone_numbers_user_digits" ON "promo_phone_numbers" ("user_id", "digits");
CREATE INDEX IF NOT EXISTS "ix_promo_phone_numbers_status" ON "promo_phone_numbers" ("status");

-- Each service's key, TextVerified's username, and the balance as last read.
CREATE TABLE IF NOT EXISTS "promo_number_services" (
  "service" varchar(12) PRIMARY KEY,
  "username" varchar(254) NOT NULL DEFAULT '',
  "key_encrypted" text NOT NULL DEFAULT '',
  "balance_cents" integer,
  "balance_read_at" timestamptz,
  "low_warned" boolean NOT NULL DEFAULT false,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

-- The number an account signed up with.
ALTER TABLE "promo_accounts" ADD COLUMN IF NOT EXISTS "phone_number_id" varchar(36) REFERENCES "promo_phone_numbers"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "ix_promo_accounts_phone_number" ON "promo_accounts" ("phone_number_id");

-- A ban copies the number it happened on, with the digits kept for a number later deleted.
ALTER TABLE "promo_bans" ADD COLUMN IF NOT EXISTS "phone_number_id" varchar(36) REFERENCES "promo_phone_numbers"("id") ON DELETE SET NULL;
ALTER TABLE "promo_bans" ADD COLUMN IF NOT EXISTS "phone_number" varchar(20) NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS "ix_promo_bans_phone_number" ON "promo_bans" ("phone_number_id", "app");
