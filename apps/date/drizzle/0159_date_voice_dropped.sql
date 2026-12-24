-- See what the AI learns your voice from (part 9): a message the member
-- dropped with its × is never an example of their voice again.
ALTER TABLE "date_messages"
  ADD COLUMN "voice_dropped" boolean NOT NULL DEFAULT false;
