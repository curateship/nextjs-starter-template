-- Copying a trader who uses TWAP orders, which Hyperliquid splits into small
-- ones and keeps in a list of their own. Only additions, to tables that hold
-- nothing on live yet.

-- How far that second list has been heard. Each list has its own mark, because
-- the two are asked at different moments and one mark would skip what landed
-- in between.
ALTER TABLE "trade_trader_heard" ADD COLUMN IF NOT EXISTS "twaps_up_to" bigint;
UPDATE "trade_trader_heard" SET "twaps_up_to" = "heard_up_to" WHERE "twaps_up_to" IS NULL;
ALTER TABLE "trade_trader_heard" ALTER COLUMN "twaps_up_to" SET NOT NULL;

-- What the trader held when the copy last sold with them. Set while part of a
-- sale is still owed: it was too small to be an order, or another sale of the
-- same copy was still working. "owed_waits" is the second of the two.
ALTER TABLE "trade_copy_legs" ADD COLUMN IF NOT EXISTS "owed_from" double precision;
ALTER TABLE "trade_copy_legs" ADD COLUMN IF NOT EXISTS "owed_waits" boolean NOT NULL DEFAULT false;
