-- The Copy trade dashboard at /copy-trade (Tyler, 30 Dec 2026). Only an
-- addition, so the release before keeps working until this one is live.
--
-- One row per admin: their left page, as the Bots dashboard's is, and what
-- they chose on the dashboard itself. No row means nothing was changed yet.
CREATE TABLE IF NOT EXISTS "trade_copy_trade_pages" (
  "user_id" varchar(36) PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "body" text NOT NULL DEFAULT '',
  "locked" boolean NOT NULL DEFAULT false,
  "cover_url" text,
  "cover_images" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- The Overview's widgets. Null reads as the starting layout.
  "widgets" jsonb,
  -- The Dashboards block's hidden rows and their order.
  "hidden_sections" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "section_order" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- The Traders table's columns switched off in its three dots.
  "hidden_columns" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
