-- Free evenings and usual places (part 2; Tyler, 24 Dec 2026: "Only after a
-- yes"). A draft that names a day waits for the member's Send, whatever
-- automate says, and a chat keeps when his evenings were offered, so they are
-- offered once.
ALTER TABLE "date_matches"
  ADD COLUMN "draft_names_day" boolean NOT NULL DEFAULT false,
  ADD COLUMN "evenings_offered_at" timestamptz;
ALTER TABLE "date_messages"
  ADD COLUMN "names_day" boolean NOT NULL DEFAULT false;
