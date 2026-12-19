-- A trip's own cover pictures (Tyler, 19 Dec 2026: "the cover photo for trip
-- is not using the default cover photos pattern"), kept as tiles to pick
-- again, up to 8. Each is its address and its Unsplash credit, or no credit
-- for an uploaded one. The cover itself stays in cover_url, which may now also
-- read 'sky' for the drawn sky. Nothing existing changes: a cover a trip has
-- already shows as its first tile without being in the list.
ALTER TABLE "travel_trips" ADD COLUMN IF NOT EXISTS "cover_images" jsonb NOT NULL DEFAULT '[]'::jsonb;
