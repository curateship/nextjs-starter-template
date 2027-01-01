# Speed

What Travel does to keep its two busy pages fast, and how to measure them
again. A performance audit on 31 Dec 2026 counted the database queries behind
each read and each change, and the code and pictures the browser downloads
(Tyler, 31 Dec 2026: "do a performance audit. check queries or code bloat",
then "fix all").

## After a change on the trip page

- **The trip is read again, alone.** Ticking Done, dragging a card, typing a
  note or adding a day reads the open trip and nothing else
  (`refreshTrip` in `trip-context.tsx`).
- **Your places stay as they were last read.** The Places block lists your
  saved places and the places from your other trips, which were most of what
  the page read. A change to a card, a day or a note can't change them, so the
  browser keeps them and puts them beside the trip
  (`readOpenTrip` in `use-caught-up.ts`).
- **A change that can change your places reads them too.** These all call
  `refresh`, which reads both:
  - Save to Places, and a rating's Save to Places.
  - Take it off the trip, which saves the place before its card goes.
  - Anything done in the Places block or a place's panel.
  - A new activity made with its save box ticked, or made from one of your
    places, since a saved place with no city gets the city of the day it was
    added to.
- **A change saved while your places are being read reads them again.** The
  browser counts the changes that may have changed them, and the places it
  keeps say which count they were asked at. Places asked for before the last
  such change are never put beside the trip.
- **Opening a trip reads both, and so does coming back to it.** The read that
  catches a trip up after another device changed it is the full one.
- **The kept places never sit on the server.** They are kept in the browser
  tab only, since the server's memory is shared by every account.
- **For new code:** a save that can't touch a saved place or another trip
  calls `refreshTrip`. A save that might calls `refresh`. When unsure, call
  `refresh`, which is only slower.

## Many cards in one write

- **One query writes all the cards.** Dragging a card, moving ticked cards,
  swapping two days, adding or removing a day, clearing a day's times, copying
  to days and deleting ticked cards each write every card they touch in one
  query. Each used to be one query a card.
- **Deleting ticked cards is all or nothing.** When one of them isn't your own
  card on a trip outside the bin, none is deleted and the error says so. Before
  31 Dec 2026 the cards ahead of that one in the list were deleted first
  (`binActivities` in `src/server/travel/trips.ts`).

## Pictures

- **A small picture gets a small file.** A Board card, a Places row, the Trips
  table, the Year view, a note's Place block, Rate the trip, the picked trip's
  cover and the row of photos ask Unsplash for a copy 480 wide
  (`small` on `CoverImage`, `src/lib/travel/small-photo.ts`).
- **The big ones stay big.** The open activity's picture, the cover behind the
  trip's left panel and a photo opened to look at keep the full file.
- **Uploaded pictures load as uploaded.** Only an Unsplash address has a
  smaller copy to ask for.

## The Trips dashboard

- **Best rated, Countries and World map share one small read.** The server
  works out the 50 best rated places, how many have stars in all, and the
  countries been to, and sends that
  (`src/server/travel/overview-places.ts`). The dashboard used to be sent every
  place done on any trip and every saved place to draw them.
- **A country marked on the World map still shows at once.** The marks are
  added to the server's countries in the browser (`withMarkedBeen` in
  `src/lib/travel/trips-lists.ts`).
- **A trip put in the Bin, or back, reads them again.** The three widgets keep
  what they show until the new read lands.
- **The left page and Overview's layout come in one request.** They were two.
- **Opening the dashboard does its three chores together.** Giving a new
  account its sample trip, marking ended trips Done and emptying the bin of
  old trips run at the same time.
- **A trip's cities are read from addresses alone.** The Trips table no longer
  reads each card's whole Google place to find its city.
- **The Trips map keeps where each destination is with the trip.** The place
  search is asked once for a destination and never again, whatever the server
  has done since ([Outside services](outside-services.md)).

## What the audit measured

A temporary database held a made-up account of 12 trips, 962 cards and 300
saved places, with one open trip of 150 cards. The counts are database queries
for one change, before and after 31 Dec 2026, without the 3 the shell adds to
every request to check who you are. Times are left out, since they are a
laptop's and changed more from run to run than from the code.

| What | Before | After |
| --- | --- | --- |
| The read after a change on the trip | 22 queries, 960 KB | 17 queries, 180 KB |
| Drag a card inside a day of 9 | 14 queries | 6 |
| Drag a card from 15 Ideas onto a day of 9 | 30 | 8 |
| Move 10 ticked cards to another day | 39 | 5 |
| Swap two days | 21 | 5 |
| Add a day at the start | 140 | 4 |
| Delete 30 ticked cards | 61 | 3 |
| Best rated, Countries and World map | 3 queries, 865 KB | 3 queries, 8 KB |
| One Unsplash photo on a card | 293 KB at 1080 wide | 66 KB at 480 wide |

- **The same data would travel zipped.** The made-up places repeat a lot, so
  960 KB of them zipped to 36 KB in the audit. Real places repeat less. The
  server still built all 960 KB each time.
- **The Trips map was counted, not timed.** Once every destination is placed
  the map's pins take 2 queries and no question to the place search. Timing
  the old way would have meant calling the place search.
- **Not measured:** how long the Board takes to draw again after a click, and
  anything in a real browser.
- **Not Travel's to fix:** the shell's own code is 1,515 KB of the 2,656 KB the
  trip page downloads, and the note editor another 539 KB. The shell also
  checks who you are with 3 queries on every request. All of that is the same
  in every app.

## Tried and left out

- **Fetching the other tabs and the windows after the Board.** The List,
  Calendar, Day, Map and Photos tabs and the trip's windows, dropdowns since, were split out of
  the trip page's first download on 31 Dec 2026, measured, and put back.
- **Why:** they are 91 KB of the 2,656 KB, 37 KB zipped. With them split out,
  the build cut the rest into 305 files in place of 275, and small files zip
  worse. The first download was 863 KB zipped with the split and 862 KB
  without. The Trips dashboard grew from 814 KB to 827 KB.
- **What the split cost:** an empty tab for a moment on a click that beat the
  download, and a trip opened with no signal that lacked a tab it had not
  fetched yet.
- **What would shrink the download:** the shell's frame and the note editor,
  which are a shell task.

## How to measure again

- **Queries:** a test file run against a temporary database beside the local
  one counts every query by wrapping `pg.Client.prototype.query`, callback
  form included, since the pool uses callbacks and a transaction uses
  promises. It calls the server functions in `src/server/travel/` directly.
  Create the database, run `scripts/migrate-database.mjs` on it, fill it with a
  made-up account, and drop it after.
- **Downloads:** `npx vite build`, then follow the static imports from the
  route's entries in `.output/server/_tanstack-start-manifest*.mjs` through
  `.output/public/assets/` and add up the files.
- **Local places and trips are test data.** They say nothing about how big a
  real account is, so the made-up account's sizes are stated with every number.
