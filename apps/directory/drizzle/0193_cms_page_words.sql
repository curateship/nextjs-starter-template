-- The title and the line under it of eight public pages (task polish/41, Part
-- 22): Events, Festivals, Jobs, Deals, Awards, Real estate, People and City
-- tracker. Until now they were fixed in the code. Only adds a column, and an
-- empty one means today's words, so the version live today runs the same with it
-- or without it.
ALTER TABLE "directory_settings" ADD COLUMN IF NOT EXISTS "page_words" jsonb NOT NULL DEFAULT '{}'::jsonb;
