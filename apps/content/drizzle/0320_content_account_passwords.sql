-- An account keeps its own password (workspace/docs/accounts/passwords.md;
-- task workspace/tasks/Features/16-account-passwords-and-sign-in.md, Parts 7,
-- 10 and 12). Tyler, 23 Dec 2026, picked "Account password kept", "Missing
-- details warning" and "Same password warning".

-- The password, encrypted with the server's key as "totp_secret_encrypted" is,
-- '' for none. A YouTube channel keeps none: it signs in with its Google
-- email's, which stays on "promo_emails".
ALTER TABLE "promo_accounts" ADD COLUMN IF NOT EXISTS "password_encrypted" text NOT NULL DEFAULT '';
-- When the first password saved for the account stopped being the one on
-- record: a different one was saved over it, or it was removed. Empty while
-- that first one is still there, which on a bought account is the seller's.
ALTER TABLE "promo_accounts" ADD COLUMN IF NOT EXISTS "password_changed_at" timestamptz;
-- A keyed fingerprint of the password (HMAC-SHA256 under the server's key),
-- '' for none. Two accounts have the same password when theirs match, so no
-- password is ever decrypted to compare.
ALTER TABLE "promo_accounts" ADD COLUMN IF NOT EXISTS "password_fingerprint" varchar(64) NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS "ix_promo_accounts_password_fingerprint" ON "promo_accounts" ("user_id", "password_fingerprint") WHERE "password_fingerprint" <> '';
