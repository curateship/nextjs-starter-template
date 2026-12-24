-- How a date went (task "features/10-thirty-four-new-features", part 1;
-- Tyler, 24 Dec 2026: "Stays, AI keeps drafting"). Three hours after a date's
-- time the lead asks, and the member answers: well, no_spark or missed. A new
-- yes after an answer clears it, so the lead is Date set again.
ALTER TABLE "date_matches"
  ADD COLUMN "date_outcome" varchar(10),
  ADD COLUMN "date_outcome_at" timestamptz,
  ADD COLUMN "earlier_dates_well" integer NOT NULL DEFAULT 0,
  ADD COLUMN "yes_after" integer NOT NULL DEFAULT 0;
