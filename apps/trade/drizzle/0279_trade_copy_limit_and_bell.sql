-- Most trades a day and Bell for practice trades, two choices of a copy
-- (Tyler, 1 Jan 2027). Empty is no limit and the bell is off, so copies already
-- running change nothing. `part` says what an order of a copy was for, so the
-- trades it opened today can be counted after they are finished. Only additions.
ALTER TABLE "trade_copies" ADD COLUMN IF NOT EXISTS "trades_per_day" integer;
ALTER TABLE "trade_copies" ADD COLUMN IF NOT EXISTS "practice_bell" boolean DEFAULT false NOT NULL;
ALTER TABLE "trade_copy_orders" ADD COLUMN IF NOT EXISTS "part" varchar(4);
CREATE INDEX IF NOT EXISTS "trade_copy_orders_opens_idx" ON "trade_copy_orders" ("copy_id") WHERE "part" = 'open';
