-- When a copy bought into a position, in milliseconds. A copy only opens on a
-- coin its wallet does not hold, so the wallet's fills since then say which
-- coins are the copy's and which the copier bought by hand. Only an addition.
ALTER TABLE "trade_copy_legs" ADD COLUMN IF NOT EXISTS "opened_at" bigint;
