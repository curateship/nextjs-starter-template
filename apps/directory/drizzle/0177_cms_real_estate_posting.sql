-- Real estate, who posts a property and what they pay (task real-estate/01,
-- Parts 10 to 14; Tyler, 22 Dec 2026: "Only the Types you tick", "2, as
-- jobs", "Pays from the first").

ALTER TABLE "real_estate_properties"
  -- Who made it: 'admin' in the dashboard, 'listing' for an agent on My
  -- listings, 'form' for an owner or landlord through Post a property.
  ADD COLUMN IF NOT EXISTS "source" varchar(10) NOT NULL DEFAULT 'admin',
  -- The agent's account. A listing's next owner never sees these.
  ADD COLUMN IF NOT EXISTS "owner_user_id" varchar(36) REFERENCES "users"("id") ON DELETE SET NULL,
  -- The two lines Ontario asks of an agent's ad.
  ADD COLUMN IF NOT EXISTS "brokerage_name" varchar(200) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "agent_title" varchar(30),
  -- When the poster ticked what their kind of ad needs: the owner's written
  -- consent for an agent, owning or letting the property for anyone else.
  ADD COLUMN IF NOT EXISTS "consent_at" timestamp with time zone,
  -- Somebody with no account, through Post a property.
  ADD COLUMN IF NOT EXISTS "poster_name" varchar(200) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "poster_email" varchar(255) NOT NULL DEFAULT '',
  -- The link that proves their email, kept scrambled, and when it runs out.
  ADD COLUMN IF NOT EXISTS "confirm_token_hash" varchar(64),
  ADD COLUMN IF NOT EXISTS "confirm_expires_at" timestamp with time zone,
  -- What their private link is signed with. The link itself is never stored,
  -- a new value ends every link sent before, and null means no link works.
  ADD COLUMN IF NOT EXISTS "manage_key" varchar(64),
  -- Photos sent with the form, until an admin approves them into the library.
  ADD COLUMN IF NOT EXISTS "uploads" jsonb NOT NULL DEFAULT '[]',
  -- Whether its poster pays for it, the price fixed when it was approved, and
  -- the payment that put it up.
  ADD COLUMN IF NOT EXISTS "pays" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "fee_cents" integer,
  ADD COLUMN IF NOT EXISTS "fee_currency" varchar(3),
  ADD COLUMN IF NOT EXISTS "paid_at" timestamp with time zone,
  -- The payment page that is open, and the payment that last went through.
  ADD COLUMN IF NOT EXISTS "stripe_session_id" varchar(255),
  ADD COLUMN IF NOT EXISTS "paid_session_id" varchar(255);

-- 'unconfirmed' is a property from the form whose email nobody has proved
-- yet. It is in no list an admin sees.
ALTER TABLE "real_estate_properties" DROP CONSTRAINT IF EXISTS "real_estate_status_check";
ALTER TABLE "real_estate_properties" ADD CONSTRAINT "real_estate_status_check"
  CHECK ("status" IN ('unconfirmed', 'draft', 'waiting', 'unpaid', 'active', 'ended', 'refused'));

ALTER TABLE "real_estate_properties" DROP CONSTRAINT IF EXISTS "real_estate_source_check";
ALTER TABLE "real_estate_properties" ADD CONSTRAINT "real_estate_source_check"
  CHECK ("source" IN ('admin', 'listing', 'form'));

ALTER TABLE "real_estate_properties" DROP CONSTRAINT IF EXISTS "real_estate_agent_title_check";
ALTER TABLE "real_estate_properties" ADD CONSTRAINT "real_estate_agent_title_check"
  CHECK ("agent_title" IS NULL OR "agent_title" IN ('salesperson', 'sales_representative', 'real_estate_agent', 'broker', 'broker_of_record'));

ALTER TABLE "real_estate_properties" DROP CONSTRAINT IF EXISTS "real_estate_fee_check";
ALTER TABLE "real_estate_properties" ADD CONSTRAINT "real_estate_fee_check"
  CHECK ("fee_cents" IS NULL OR "fee_cents" > 0);

-- Nothing waits for a payment without a price to pay.
ALTER TABLE "real_estate_properties" DROP CONSTRAINT IF EXISTS "real_estate_unpaid_has_fee_check";
ALTER TABLE "real_estate_properties" ADD CONSTRAINT "real_estate_unpaid_has_fee_check"
  CHECK ("status" <> 'unpaid' OR ("fee_cents" IS NOT NULL AND "fee_currency" IS NOT NULL));

CREATE INDEX IF NOT EXISTS "ix_real_estate_owner" ON "real_estate_properties" ("owner_user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "ux_real_estate_confirm_token"
  ON "real_estate_properties" ("confirm_token_hash") WHERE "confirm_token_hash" IS NOT NULL;

-- Settings → Directory → Real estate, one row per site.
CREATE TABLE IF NOT EXISTS "real_estate_settings" (
  "workspace_id" varchar(36) PRIMARY KEY NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  -- How many properties one listing has up or waiting before the next one costs.
  "free_properties" integer NOT NULL DEFAULT 2,
  -- What one more costs, for sale and for rent. Null means it cannot be bought.
  "sale_fee_cents" integer,
  "rent_fee_cents" integer,
  "currency" varchar(3) NOT NULL DEFAULT 'cad',
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "real_estate_settings_free_check" CHECK ("free_properties" BETWEEN 0 AND 100),
  CONSTRAINT "real_estate_settings_fees_check" CHECK (("sale_fee_cents" IS NULL OR "sale_fee_cents" >= 50) AND ("rent_fee_cents" IS NULL OR "rent_fee_cents" >= 50))
);

-- "Who can add properties": the listing Types an admin ticked. A deleted Type
-- leaves by itself.
CREATE TABLE IF NOT EXISTS "real_estate_poster_types" (
  "workspace_id" varchar(36) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "type_id" varchar(36) NOT NULL REFERENCES "directory_listing_types"("id") ON DELETE CASCADE,
  CONSTRAINT "real_estate_poster_types_pk" PRIMARY KEY ("workspace_id", "type_id")
);

-- An invitation is to claim a listing or to post its properties, and each is
-- remembered on its own (Part 14).
ALTER TABLE "directory_claim_outreach"
  ADD COLUMN IF NOT EXISTS "kind" varchar(10) NOT NULL DEFAULT 'claim';
ALTER TABLE "directory_claim_outreach" DROP CONSTRAINT IF EXISTS "directory_claim_outreach_kind_check";
ALTER TABLE "directory_claim_outreach" ADD CONSTRAINT "directory_claim_outreach_kind_check"
  CHECK ("kind" IN ('claim', 'property'));
DROP INDEX IF EXISTS "ux_directory_claim_outreach_listing_email";
CREATE UNIQUE INDEX IF NOT EXISTS "ux_directory_claim_outreach_listing_email"
  ON "directory_claim_outreach" ("listing_id", "to_email", "kind");
