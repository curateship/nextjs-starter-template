-- The smallest trade that counts (Tyler, 1 Jan 2027). `sizes_counted` says a
-- wallet's daily totals know how big its small trades were, and
-- `figures_smallest_usd` is the setting its figures were worked out with, so a
-- new setting works them out again. Only additions.
ALTER TABLE "trade_trader_records" ADD COLUMN IF NOT EXISTS "sizes_counted" boolean DEFAULT false NOT NULL;
ALTER TABLE "trade_trader_records" ADD COLUMN IF NOT EXISTS "figures_smallest_usd" double precision;
