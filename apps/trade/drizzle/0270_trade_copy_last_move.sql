-- When the trader made the last trade a copy of an address acted on, in
-- milliseconds. A trader's two lists are read one after the other, so an older
-- trade can turn up second, and what the trader held after the newer one has
-- already counted it. Only an addition: copies of members keep it empty.
ALTER TABLE "trade_copy_legs" ADD COLUMN IF NOT EXISTS "last_move_at" bigint;
