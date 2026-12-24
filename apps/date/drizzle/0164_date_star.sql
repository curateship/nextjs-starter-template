-- A star on a lead (part 25), kept on its card and its chat alike.
ALTER TABLE "date_profiles" ADD COLUMN "starred_at" timestamptz;
ALTER TABLE "date_matches" ADD COLUMN "starred_at" timestamptz;
