-- The lines the Trend lines indicator draws, one row for each person, market
-- and timeframe (Tyler, 27 Dec 2026). Code draws a line once and then leaves
-- it where it is, so the lines are kept here and the chart only paints them.
-- They are not drawings: a line becomes one in trade_chart_drawings when
-- somebody keeps it.
--
-- `basis` is what the lines were worked out with: the settings that move them,
-- the candles they were read from, and the newest stock split. A row whose
-- basis changed is worked out again from the start.
--
-- `state` is null on a timeframe that was opened with Trend lines off there.
-- The row still says the market was opened, which is what decides the markets
-- to watch.
CREATE TABLE IF NOT EXISTS "trade_trend_lines" (
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "market_key" varchar(180) NOT NULL,
  "interval" varchar(4) NOT NULL,
  "basis" text,
  "state" jsonb,
  "opened_at" timestamp with time zone,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY ("user_id", "market_key", "interval")
);

CREATE INDEX IF NOT EXISTS "trade_trend_lines_opened_idx"
  ON "trade_trend_lines" ("user_id", "opened_at");

-- The extra market folders whose coins send trend line alerts, by id.
ALTER TABLE "trade_prefs"
  ADD COLUMN IF NOT EXISTS "trend_line_folders" jsonb;
