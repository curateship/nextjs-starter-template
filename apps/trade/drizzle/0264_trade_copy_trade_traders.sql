-- Copy trade's list of Hyperliquid traders (Tyler, 30 and 31 Dec 2026).
--
-- Nothing here is an account's own trading. It is public data about wallets
-- nobody on this app owns, and what one admin marked on them.

-- Every wallet in the file behind Hyperliquid's leaderboard page, as of the
-- last hourly read. Written over every hour, so it holds only what the file
-- says and nothing worked out.
CREATE TABLE IF NOT EXISTS "trade_trader_listings" (
  "address" varchar(42) PRIMARY KEY,
  "name" varchar(40),
  "account_value" double precision NOT NULL,
  "day_pnl" double precision NOT NULL,
  "day_percent" double precision NOT NULL,
  "month_pnl" double precision NOT NULL,
  "month_percent" double precision NOT NULL,
  "month_volume" double precision NOT NULL,
  "all_pnl" double precision NOT NULL,
  "all_percent" double precision NOT NULL,
  "all_volume" double precision NOT NULL,
  -- False once the file no longer has it. The row stays, with its last figures.
  "listed" boolean NOT NULL DEFAULT true,
  "first_seen_at" timestamp with time zone NOT NULL DEFAULT now()
);

-- What Trade worked out from reading a wallet itself. One row per wallet read,
-- and one for each wallet linked under it.
CREATE TABLE IF NOT EXISTS "trade_trader_records" (
  "address" varchar(42) PRIMARY KEY,
  "kind" varchar(10),
  -- The wallet a linked one is counted in. Null on a wallet of its own.
  "master_address" varchar(42),
  "account_value" double precision,
  "month_volume" double precision,
  "all_pnl" double precision,
  "all_volume" double precision,
  "first_day" bigint,
  -- Where the record starts when Hyperliquid's limit cut it. Null means the
  -- record goes back to the wallet's first trade.
  "record_start" bigint,
  "last_trade_at" bigint,
  -- The newest buy or sell read, so the next read asks only for what is new,
  -- and the trades still open at that moment.
  "read_up_to" bigint NOT NULL DEFAULT 0,
  "open_trades" jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- One total per Toronto day, everything past 100 days in one of its own.
  "days" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "history" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- The figures for 30 days, 90 days and all, and the day they were worked out.
  "figures" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "figures_day" varchar(10),
  "linked" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "linked_total" integer NOT NULL DEFAULT 0,
  -- True once somebody touched it: its trades are kept too.
  "keeps_trades" boolean NOT NULL DEFAULT false,
  -- In the table for 90 days when the figures were last worked out.
  "ranked" boolean NOT NULL DEFAULT false,
  -- The file's all-time volume at the last read. A different one now means
  -- the wallet has traded since.
  "listed_volume" double precision,
  "read_at" timestamp with time zone,
  "tried_at" timestamp with time zone,
  "read_error" text,
  "failures" integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS "trade_trader_records_master_idx"
  ON "trade_trader_records" ("master_address")
  WHERE "master_address" IS NOT NULL;

-- The finished trades of a wallet somebody touched.
CREATE TABLE IF NOT EXISTS "trade_trader_trades" (
  "address" varchar(42) NOT NULL,
  "id" varchar(120) NOT NULL,
  "market_id" varchar(80) NOT NULL,
  "direction" varchar(5) NOT NULL,
  "opened_at" bigint NOT NULL,
  "closed_at" bigint NOT NULL,
  "entry_px" double precision NOT NULL,
  "exit_px" double precision NOT NULL,
  "usd" double precision NOT NULL,
  "pnl" double precision NOT NULL,
  "fees" double precision NOT NULL,
  "buys" integer NOT NULL,
  "sells" integer NOT NULL,
  "liquidated" boolean NOT NULL DEFAULT false,
  "orders" jsonb NOT NULL DEFAULT '[]'::jsonb,
  PRIMARY KEY ("address", "id")
);

CREATE INDEX IF NOT EXISTS "trade_trader_trades_closed_idx"
  ON "trade_trader_trades" ("address", "closed_at" DESC);

-- What each whole day made, for the top of the list and every wallet somebody
-- touched. Permanent: once a day falls off Hyperliquid's end it cannot be
-- asked for again.
CREATE TABLE IF NOT EXISTS "trade_trader_days" (
  "address" varchar(42) NOT NULL,
  "day" varchar(10) NOT NULL,
  "pnl" double precision NOT NULL,
  "percent" double precision,
  "trades" integer NOT NULL,
  "won" integer NOT NULL,
  PRIMARY KEY ("address", "day")
);

CREATE TABLE IF NOT EXISTS "trade_trader_folders" (
  "id" varchar(36) PRIMARY KEY,
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" varchar(80) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "ux_trade_trader_folders_name"
  ON "trade_trader_folders" ("user_id", lower("name"));

-- What one admin marked on a wallet.
CREATE TABLE IF NOT EXISTS "trade_trader_marks" (
  "user_id" varchar(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "address" varchar(42) NOT NULL,
  "following_since" timestamp with time zone,
  "folder_id" varchar(36) REFERENCES "trade_trader_folders"("id") ON DELETE SET NULL,
  "notes" text NOT NULL DEFAULT '',
  "added_at" timestamp with time zone,
  "opened_at" timestamp with time zone,
  PRIMARY KEY ("user_id", "address")
);

CREATE INDEX IF NOT EXISTS "trade_trader_marks_address_idx"
  ON "trade_trader_marks" ("address");

-- Hidden from every admin's table, not only from the one who hid it.
CREATE TABLE IF NOT EXISTS "trade_trader_hidden" (
  "address" varchar(42) PRIMARY KEY,
  "hidden_by" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  "hidden_at" timestamp with time zone NOT NULL DEFAULT now()
);

-- A trader scan is one of the shell's saved views on the Traders table. This
-- is who passed it when it was last opened, so the block can count the new ones.
CREATE TABLE IF NOT EXISTS "trade_trader_scans" (
  "view_id" varchar(36) PRIMARY KEY REFERENCES "saved_views"("id") ON DELETE CASCADE,
  "seen" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "seen_at" timestamp with time zone NOT NULL DEFAULT now()
);

-- The one row of Copy trade's settings and its reader's own state, shared by
-- the website and the worker, which read Hyperliquid from the same address.
CREATE TABLE IF NOT EXISTS "trade_copy_trade_settings" (
  "id" varchar(16) PRIMARY KEY,
  "rules" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "file_read_at" timestamp with time zone,
  "file_tried_at" timestamp with time zone,
  "file_error" text,
  "file_wallets" integer NOT NULL DEFAULT 0,
  "file_skipped" integer NOT NULL DEFAULT 0,
  -- What the reader has spent of its own allowance in the minute it is in.
  "spent_minute" bigint NOT NULL DEFAULT 0,
  "spent" integer NOT NULL DEFAULT 0,
  -- Ask nothing before this, after Hyperliquid refused.
  "hold_until" bigint NOT NULL DEFAULT 0,
  "refusals" integer NOT NULL DEFAULT 0
);

INSERT INTO "trade_copy_trade_settings" ("id") VALUES ('copy-trade')
ON CONFLICT DO NOTHING;
