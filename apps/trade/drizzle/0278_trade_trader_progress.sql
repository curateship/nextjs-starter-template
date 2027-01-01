-- How far the read of a wallet's trades has come, for the Status column of Copy
-- trade's Traders table (Tyler, 1 Jan 2027). Only there while a wallet is being
-- read: the website and the worker are two programs, so the column is how one
-- sees what the other is doing. Only an addition.
ALTER TABLE "trade_trader_records" ADD COLUMN IF NOT EXISTS "progress" jsonb;
