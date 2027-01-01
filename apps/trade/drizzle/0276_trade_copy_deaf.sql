-- Since when Copy trade hears no trades, and when the bell said so (Tyler,
-- 1 Jan 2027). Both are empty while it hears them. Only additions.
ALTER TABLE "trade_copy_trade_settings" ADD COLUMN IF NOT EXISTS "deaf_since" bigint;
ALTER TABLE "trade_copy_trade_settings" ADD COLUMN IF NOT EXISTS "deaf_said_at" bigint;
