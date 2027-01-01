-- When a copy of a Hyperliquid address began or was last resumed, in
-- milliseconds. Trades from before it are not the copy's to answer. Only an
-- addition: copies of members keep it empty.
ALTER TABLE "trade_copies" ADD COLUMN IF NOT EXISTS "heard_from" bigint;
