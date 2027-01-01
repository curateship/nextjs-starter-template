-- A copy's own rules for the trader's adds and part sales, a size as a percent
-- of the wallet, and selling on while paused (Tyler, 1 Jan 2027).
--
-- The defaults are what every copy did before, so a running copy goes on as it
-- was. Only additions.
ALTER TABLE "trade_copies" ADD COLUMN IF NOT EXISTS "adds" varchar(5) NOT NULL DEFAULT 'again';
ALTER TABLE "trade_copies" ADD COLUMN IF NOT EXISTS "part_sales" varchar(5) NOT NULL DEFAULT 'share';
-- Null is a size in dollars, in "dollars_per_trade".
ALTER TABLE "trade_copies" ADD COLUMN IF NOT EXISTS "percent_per_trade" double precision;
ALTER TABLE "trade_copies" ADD COLUMN IF NOT EXISTS "sells_paused" boolean NOT NULL DEFAULT false;
ALTER TABLE "trade_copies" DROP CONSTRAINT IF EXISTS "trade_copies_adds_check";
ALTER TABLE "trade_copies" ADD CONSTRAINT "trade_copies_adds_check" CHECK ("adds" IN ('same', 'again'));
ALTER TABLE "trade_copies" DROP CONSTRAINT IF EXISTS "trade_copies_part_sales_check";
ALTER TABLE "trade_copies" ADD CONSTRAINT "trade_copies_part_sales_check" CHECK ("part_sales" IN ('share', 'keep'));

-- What a new copy starts with, as sets with names. They belong to the account,
-- and its first one is made from the numbers in "trade_copy_trade_settings".
CREATE TABLE IF NOT EXISTS "trade_copy_rule_sets" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" varchar(40) NOT NULL,
  "rules" jsonb NOT NULL,
  "is_default" boolean NOT NULL DEFAULT false,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "ux_trade_copy_rule_sets_name" ON "trade_copy_rule_sets" ("user_id", lower("name"));
CREATE UNIQUE INDEX IF NOT EXISTS "ux_trade_copy_rule_sets_default" ON "trade_copy_rule_sets" ("user_id") WHERE "is_default";
