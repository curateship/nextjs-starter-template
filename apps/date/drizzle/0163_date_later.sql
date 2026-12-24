-- Later on a lead (part 24; Tyler, 24 Dec 2026: "Until tomorrow morning"): it
-- waits on nobody until this moment. A card and a chat are each a lead by
-- themselves, so both carry it.
ALTER TABLE "date_profiles" ADD COLUMN "later_until" timestamptz;
ALTER TABLE "date_matches" ADD COLUMN "later_until" timestamptz;
