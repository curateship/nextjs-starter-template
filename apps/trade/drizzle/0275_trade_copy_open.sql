-- What each copy still holds, and what it is up or down on it now (Tyler,
-- 1 Jan 2027). Only the trading engine hears prices, so it writes this and the
-- website reads it. Only an addition.
CREATE TABLE IF NOT EXISTS "trade_copy_open" (
  "copy_id" varchar(36) NOT NULL REFERENCES "trade_copies"("id") ON DELETE CASCADE,
  "market_key" varchar(120) NOT NULL,
  "opened_at" bigint NOT NULL,
  -- The copy's own coins, a short with a minus.
  "coins" double precision NOT NULL,
  "px" double precision,
  "px_at" bigint,
  "open_usd" double precision,
  -- The day in Toronto that the next two are the start of.
  "day" varchar(10) NOT NULL,
  "day_coins" double precision NOT NULL,
  "day_usd" double precision,
  PRIMARY KEY ("copy_id", "market_key")
);
