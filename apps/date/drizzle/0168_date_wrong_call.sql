-- Mark a swipe as wrong (part 19): the member said the AI's like or pass on
-- this card was the wrong call. The swipe on the app stays as it was.
ALTER TABLE "date_profiles" ADD COLUMN "wrong_call_at" timestamptz;
