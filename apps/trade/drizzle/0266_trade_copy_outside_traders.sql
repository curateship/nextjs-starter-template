-- Copying a Hyperliquid wallet nobody on this app owns (Tyler, 30 and 31 Dec
-- 2026). Only additions and two columns that may now be empty, so the release
-- before keeps working until this one is live.

-- A copy follows either a member's wallet, as every copy so far does, or a
-- Hyperliquid address.
ALTER TABLE "trade_copies" ALTER COLUMN "trader_user_id" DROP NOT NULL;
ALTER TABLE "trade_copies" ALTER COLUMN "trader_wallet_id" DROP NOT NULL;
ALTER TABLE "trade_copies" ADD COLUMN IF NOT EXISTS "trader_address" varchar(42);
-- "both", "long" or "short": which of the trader's trades are copied.
ALTER TABLE "trade_copies" ADD COLUMN IF NOT EXISTS "side" varchar(5) NOT NULL DEFAULT 'both';
-- The trader has to have put in at least this much. Null copies any size.
ALTER TABLE "trade_copies" ADD COLUMN IF NOT EXISTS "min_trader_usd" double precision;
-- Coins to leave out. Only one of this and "coins" is ever filled in.
ALTER TABLE "trade_copies" ADD COLUMN IF NOT EXISTS "coins_out" jsonb;
ALTER TABLE "trade_copies" DROP CONSTRAINT IF EXISTS "trade_copies_trader_check";
ALTER TABLE "trade_copies" ADD CONSTRAINT "trade_copies_trader_check" CHECK (
  ("trader_address" IS NULL AND "trader_user_id" IS NOT NULL AND "trader_wallet_id" IS NOT NULL)
  OR ("trader_address" IS NOT NULL AND "trader_user_id" IS NULL AND "trader_wallet_id" IS NULL)
);
ALTER TABLE "trade_copies" DROP CONSTRAINT IF EXISTS "trade_copies_side_check";
ALTER TABLE "trade_copies" ADD CONSTRAINT "trade_copies_side_check" CHECK ("side" IN ('both', 'long', 'short'));
-- One running or paused copy of an address in each of your wallets, so a
-- practice copy and a real one of the same trader can run side by side.
CREATE UNIQUE INDEX IF NOT EXISTS "trade_copies_one_address_idx"
  ON "trade_copies" ("copier_user_id", "copier_wallet_id", "trader_address")
  WHERE "status" <> 'stopped' AND "trader_address" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "trade_copies_address_idx"
  ON "trade_copies" ("trader_address", "status")
  WHERE "trader_address" IS NOT NULL;

-- The trader is in, and has not put in the copy's smallest amount yet.
ALTER TABLE "trade_copy_legs" ADD COLUMN IF NOT EXISTS "waiting" boolean NOT NULL DEFAULT false;
-- The trader's orders already acted on in this position, so an order that
-- fills in pieces over minutes is one add and not ten.
ALTER TABLE "trade_copy_legs" ADD COLUMN IF NOT EXISTS "order_keys" jsonb NOT NULL DEFAULT '[]'::jsonb;

-- When the trader traded and at what price, beside what the copy did.
ALTER TABLE "trade_copy_orders" ADD COLUMN IF NOT EXISTS "trader_at" bigint;
ALTER TABLE "trade_copy_orders" ADD COLUMN IF NOT EXISTS "trader_px" double precision;

ALTER TABLE "trade_copy_fills" ALTER COLUMN "trader_user_id" DROP NOT NULL;
ALTER TABLE "trade_copy_fills" ADD COLUMN IF NOT EXISTS "trader_address" varchar(42);
ALTER TABLE "trade_copy_fills" ADD COLUMN IF NOT EXISTS "px" double precision;
ALTER TABLE "trade_copy_fills" ADD COLUMN IF NOT EXISTS "sz" double precision;
ALTER TABLE "trade_copy_fills" ADD COLUMN IF NOT EXISTS "trader_at" bigint;
ALTER TABLE "trade_copy_fills" ADD COLUMN IF NOT EXISTS "trader_px" double precision;

-- Taken off the Journal by its bin. The row stays, because Copy trade counts
-- what each copy skipped.
ALTER TABLE "trade_copy_notes" ADD COLUMN IF NOT EXISTS "hidden_at" timestamp with time zone;
CREATE INDEX IF NOT EXISTS "trade_copy_notes_copy_idx" ON "trade_copy_notes" ("copy_id", "created_at");

-- How far each copied address has been heard. A dropped line or a restart
-- reads on from here, so no trade is missed and none is copied twice.
CREATE TABLE IF NOT EXISTS "trade_trader_heard" (
  "address" varchar(42) PRIMARY KEY,
  "heard_up_to" bigint NOT NULL,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

-- What followed traders opened and closed, for the notices and the Overview.
-- The key is what stops two programs telling the same thing twice.
CREATE TABLE IF NOT EXISTS "trade_trader_moves" (
  "address" varchar(42) NOT NULL,
  "market_id" varchar(80) NOT NULL,
  "at" bigint NOT NULL,
  "kind" varchar(6) NOT NULL,
  "direction" varchar(5) NOT NULL,
  -- Up or down from where they got in, on a close. Null on an open.
  "percent" double precision,
  PRIMARY KEY ("address", "market_id", "at", "kind")
);
CREATE INDEX IF NOT EXISTS "trade_trader_moves_at_idx" ON "trade_trader_moves" ("at");

-- What a new copy starts with, and the most money in all copies at once. Read
-- through readCopyDefaults.
ALTER TABLE "trade_copy_trade_settings" ADD COLUMN IF NOT EXISTS "copies" jsonb NOT NULL DEFAULT '{}'::jsonb;
-- Listen to every coin. Off until Tyler has seen what it costs the server.
ALTER TABLE "trade_copy_trade_settings" ADD COLUMN IF NOT EXISTS "listen" boolean NOT NULL DEFAULT false;
-- What the listener last said about itself.
ALTER TABLE "trade_copy_trade_settings" ADD COLUMN IF NOT EXISTS "listen_state" jsonb NOT NULL DEFAULT '{}'::jsonb;
