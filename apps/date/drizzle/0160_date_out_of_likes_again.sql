-- Out of likes resumes itself (part 20): the moment the app's own words said
-- likes come back, and whether swiping was running when the wall came. Every
-- other stop screen leaves both empty and waits for Resume.
ALTER TABLE "date_accounts"
  ADD COLUMN "look_again_at" timestamptz,
  ADD COLUMN "swiping_at_stop" boolean NOT NULL DEFAULT false;
