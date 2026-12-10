-- Proxy quality (workspace/docs/browser/proxy-quality.md, task
-- workspace/tasks/Features/10-proxy-quality.md). Tyler, 9 Dec 2026: "Need to
-- make sure we have these for proxy to maake sure proxy is quality", with his
-- list: ping, ASN and hostname, a blacklist check, WebRTC and DNS leaks, and
-- the Google test.

-- What a person types about a proxy, what the checks read, and the grade.
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "seller" varchar(120) NOT NULL DEFAULT '';
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "bought_country" varchar(2) NOT NULL DEFAULT '';
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "fixed_address" boolean NOT NULL DEFAULT false;
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "sticky_minutes" integer;
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "quality" jsonb;
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "grade" varchar(10);
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "grade_reasons" jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "graded_at" timestamptz;
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "bad_since" timestamptz;
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "released_at" timestamptz;
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "bad_pending_since" timestamptz;
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "full_checked_at" timestamptz;
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "site_tested_at" timestamptz;
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "blacklist_checked_at" timestamptz;
-- A pasted line named no protocol, or nobody picked a kind: the first test
-- finds the protocol that works, and the network check sets the kind.
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "protocol_guessed" boolean NOT NULL DEFAULT false;
ALTER TABLE "promo_proxies" ADD COLUMN IF NOT EXISTS "kind_guessed" boolean NOT NULL DEFAULT false;

-- Each captcha a job met, against the proxy it went out through.
CREATE TABLE IF NOT EXISTS "promo_proxy_captchas" (
  "id" varchar(36) PRIMARY KEY,
  "proxy_id" varchar(36) NOT NULL REFERENCES "promo_proxies"("id") ON DELETE CASCADE,
  "network" varchar(20) NOT NULL,
  "seen_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "ix_promo_proxy_captchas_proxy" ON "promo_proxy_captchas" ("proxy_id", "seen_at" DESC);

-- Settings -> Proxies: the grade's limits, each network's rule, and this
-- month's IPQualityScore lookups.
CREATE TABLE IF NOT EXISTS "promo_proxy_settings" (
  "id" varchar(20) PRIMARY KEY,
  "fast_ms" integer NOT NULL DEFAULT 100,
  "slow_ms" integer NOT NULL DEFAULT 300,
  "fraud_watch" integer NOT NULL DEFAULT 75,
  "fraud_bad" integer NOT NULL DEFAULT 85,
  "network_rules" jsonb,
  "ipqs_monthly_cap" integer NOT NULL DEFAULT 1000,
  "ipqs_month" varchar(7) NOT NULL DEFAULT '',
  "ipqs_used" integer NOT NULL DEFAULT 0,
  "ipqs_warned_month" varchar(7) NOT NULL DEFAULT '',
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

-- The IPQualityScore key, scrambled like the other keys.
ALTER TABLE "video_settings" ADD COLUMN IF NOT EXISTS "ipqs_key" text;

-- A ban keeps the proxy's grade, fraud score and network type from that
-- moment, beside where it ran.
ALTER TABLE "promo_bans" ADD COLUMN IF NOT EXISTS "proxy_grade" varchar(10);
ALTER TABLE "promo_bans" ADD COLUMN IF NOT EXISTS "proxy_kind" varchar(12);
ALTER TABLE "promo_bans" ADD COLUMN IF NOT EXISTS "proxy_ip" varchar(64) DEFAULT '' NOT NULL;
ALTER TABLE "promo_bans" ADD COLUMN IF NOT EXISTS "proxy_fraud_score" integer;
ALTER TABLE "promo_bans" ADD COLUMN IF NOT EXISTS "proxy_network" varchar(60);
ALTER TABLE "promo_bans" ADD COLUMN IF NOT EXISTS "proxy_failed_checks" jsonb NOT NULL DEFAULT '[]'::jsonb;

-- A SIM phone's outside address gets the network and blacklist checks too.
ALTER TABLE "promo_phones" ADD COLUMN IF NOT EXISTS "address_quality" jsonb;

-- The city a browser run went out from, for the city change warning (part 42).
ALTER TABLE "promo_browser_sessions" ADD COLUMN IF NOT EXISTS "exit_city" varchar(80) NOT NULL DEFAULT '';
