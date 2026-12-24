-- Been here, a tick on a saved place for somewhere visited before Travel
-- (Tyler, 23 Dec 2026: "Nothing, just the tick"). Off for every place saved
-- so far. A ticked place shows on Been, the maps and the Countries widget.
ALTER TABLE "travel_saved_places" ADD COLUMN IF NOT EXISTS "been" boolean NOT NULL DEFAULT false;
