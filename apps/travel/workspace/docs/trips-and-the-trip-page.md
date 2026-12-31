# Trips and the trip page

## Tyler's rules

These are Tyler's answers of 2 Nov 2026, in his words where he gave words.
They outrank the code.

- **The flow:** "create trip in table dashboard > trip > 3 panel dashboard > left panel trip details, middle panel schedule with board view as default. Col 1 is day 1, col 2 is day 2 etc.. and each day cards is activities for each day, clicking on the card opens up the activity details on right panel."
- **Copy Project:** "copy the Ui from the project app 3 panel dashboard."
- **Who uses it:** anyone who signs up, and each person sees only their own trips.
- **Maps:** Google Maps, for addresses, opening hours and travel times.
- **Money:** one currency per trip, picked when the trip is made. Changing it
  in Trip settings changes only the sign, and on a trip with a cost or a budget
  the list's foot says so: "Amounts stay the same. Only the currency sign
  changes."
- **A new trip** needs a name and a number of days. Dates are optional and can be added later.
- **A card shows everything:** the photo, title, start time, type icon, cost and the Booked or To book mark.
- **Activity types:** each person edits their own list in Settings → App settings.
- **Pricing:** free for now.
- **Sample trip:** Tokyo, 5 days.
- **Pictures:** "Add unsplash for images for activities and cover photo."
- **The Trips dashboard is one three-panel design** (Tyler, 12 Nov 2026: "We
  need to consolidate and reorganize the trips dashboard. It needs to be one
  cohesive 3 panel design"). This replaced his rule of 6 Nov 2026 that the
  Trips table stays a table. Its rules are in
  [The Trips dashboard](trips-dashboard.md).

## Who sees a trip

- **A trip belongs to the one person who made it.** Every server call checks
  the signed-in account owns the trip (`requireTrip` in
  `src/server/travel/access.ts`). The check is the account alone, not the
  site, so a person's trips are the same whichever site they sign in through.
- **Someone else's trip answers like one that doesn't exist:** "That trip
  doesn't exist or you can't see it." An id can't be used to learn a trip is
  there.

## The Trips dashboard

`/trips` is the Trips dashboard: Overview's widgets, the Trips table and
Places, picked from the Dashboards block in its left panel. Its tabs, the Bin,
New trip, the currency it starts on, and Copy trip are in
[The Trips dashboard](trips-dashboard.md).

## The time zone of a new trip

Tyler, 6 Nov 2026: "New trip + destination change".

- **New trip fills it in** from the destination. Open-Meteo's free place
  search, which the weather already uses, gives each place its time zone, so
  "Tokyo" becomes Asia/Tokyo. It happens after the trip is saved, so a slow or
  failed search never stops the trip being made.
- **A new destination changes it too**, in Trip settings → Destination, but
  only while the time zone is still the one Travel filled in, or is empty.
- **The list in Trip settings → Time zone** shows the time now in each zone on
  the right, such as "9:05 PM", and this computer's time beside "Where I am".
  The times are worked out once, as the list opens.
- **Its search finds a country too,** since most zones are named after a city:
  "Japan" finds Asia/Tokyo and "Canada" finds all of Canada's. Zones with the
  words in their own name come first, so "India" lists the zones of Indiana
  before India's own. Which zone belongs to which country comes from the browser,
  so nothing is asked of a server. A browser that can't say searches by the
  zones' names alone (`src/lib/travel/zone-countries.ts`).
- **A time zone picked in Trip settings → Time zone is never changed,** and it
  covers the whole trip: the phone calendar uses it for every card. While it is
  the one Travel filled in, each card uses the time zone of where it is
  ([The phone calendar](phone-calendar.md)).
  `travel_trips.time_zone_guessed` remembers which kind it is
  (`drizzle/0105_travel_time_zone_guessed.sql`). The sample trip's Asia/Tokyo
  counts as filled in.
- **A country with several time zones**, such as "USA", gets Open-Meteo's
  first answer. A destination it can't place leaves the time zone as it was.
- The time zone decides Today on the board, the phone calendar's times and
  which hour the rain at a card's hour reads from.
- The code is `readTripDestination` in `src/server/travel/trip-destination.ts`,
  which finds the destination's country for its flag in the same search. It is
  called by the New trip and Trip settings endpoints in
  `src/lib/api/travel/trips.ts`.

## Available time

Trip settings → Available time, under Time zone, is the hours each day lists on
the Board (Tyler, 27 Dec 2026: "Set activities available time setting here like
from 8am - 8pm so that the list of times does not show all 24h").

- **A new trip starts with the hours of the last one you made,** its weekends and the two
  settings below included. The sample trip doesn't count. A first trip gets 8:00 AM to
  8:00 PM, and so did every trip made before 27 Dec 2026.
- **From and To** are in half hours, and 9:00 AM to 5:00 PM lists 16 of them a day. The end can
  be past midnight, as late as "6:00 AM, next day", and never more than a whole day on.
- **Weekends have their own** gives Saturdays and Sundays a From and To of their own. It is
  there only on a trip with dates.
- **Every** is how far apart the Board's times are: 15 minutes, 30 minutes or 1 hour.
- **Time between activities** is a row of its own: None, 15 minutes or 30 minutes. With either, a
  museum ending at 3:00 PM makes 3:30 PM the first free time after it, on half-hour times.
  Next free time and the pull-down keep the same room. It changes which times are offered
  and nothing else: cards already close together stay, with no new warning.
- **One day can have its own hours** ([The hours of a day](the-day-board.md#the-hours-of-a-day)).
- **It hides nothing.** A card outside the hours still shows on its day.
- **A copied trip** keeps its hours, and each day's own.
- They are one checked JSON value, `travel_trips.hours`
  (`drizzle/0142_travel_trip_hours.sql`, `readTripHours` in
  `src/lib/travel/rules.ts`). Two quick picks both hold, because each saves only
  its own part.

## The Year widget

The year as bars, one per dated trip, is Overview's Year widget on the Trips
dashboard ([The Trips dashboard](trips-dashboard.md)). It was the Trips
table's Year tab, from Tyler's "Cover, name, dates" of 6 Nov 2026, until
12 Nov 2026.

- **A short trip's name carries on past its bar,** so bars take a new row
  whenever the next trip starts within about six weeks of one already on that
  row.
- **It opens on the year of the next trip** that hasn't ended, or this year.
  Pressing the year between the arrows goes back there.
- **A trip over New Year** shows in both years, cut at the edge.
- **On a phone** the months keep a 720px width and scroll sideways.
- The code is `TripsYearView` in `src/components/travel/trips-year-view.tsx`
  and `yearBars` in `src/lib/travel/trip-year.ts`.

## Opening on the trip that's on now

Tyler, 6 Nov 2026: "On sign-in and Home", then "Travel-only address".

- **`/trips/today`** opens the trip that's on today, always on the Board at
  today's column and with no filter, whatever tab the trip was left on. With no
  trip on it opens the Trips table. A trip is on when today,
  where the trip is, is one of its days. With two on at once, the one that
  started last wins. Archived trips and trips in the Bin don't count.
- **To make it where members land**, an admin types `/trips/today` in
  Settings → General → member home route. Signing in and opening Home then
  go there. With no trip on, members land on the Trips table, not Home's plan
  and feedback page. Admins keep their own home route.
- **Trips in the left menu still opens the table.**
- It only forwards, replacing itself in the browser's history, so Back never
  lands on it.
- Nothing changed in the shell's Home: the address is Travel's own route,
  `src/routes/_authenticated/trips/today.tsx`, and the lookup is
  `findTripOnToday` in `src/server/travel/trip-today.ts`.

## The cover photo

A new trip gets its cover by itself (Tyler, 3 Nov 2026: "Always, by
itself"). Create trip searches Unsplash for the destination and takes the
top photo, with the credit Unsplash asks for. Unsplash is told the photo was
used before it is set, as its rules ask, the same as picking one by hand.

Since 19 Dec 2026 the cover is the Cover photo every other page in the apps has
(Tyler: "the cover photo for trip is not using the default cover photos
pattern"), and a new trip still starts on "Photo of the place".

- **Trip settings → Cover photo** shows tiles: None, Sky, the trip's own
  pictures, then + to add one. Cover from Unsplash is under them, when Unsplash
  is set up. Pictures added stay as tiles to switch between
  (`cover_images` on `travel_trips`,
  `drizzle/0137_travel_trip_cover_images.sql`).
- **Sky** is the drawn sky the other pages have. A trip starts on it when it has
  no destination, there's no `UNSPLASH_ACCESS_KEY`, Unsplash finds nothing, or it
  doesn't answer. The trip is always made; a failed search never stops it.
- **Trips made before then** keep the cover they had, None included.
- **Copy trip** keeps the cover and its pictures, and the sample trip starts on
  Sky.
- **At most 30 covers in 10 minutes** per person, since Unsplash allows few
  searches an hour. A trip past that starts on Sky.
- The code is `src/server/travel/trip-cover.ts`, run by the New trip
  endpoint in `src/lib/api/travel/trips.ts`.

## The sample trip

A person's first visit to Trips makes "Tokyo, 5 days" (Tyler, 2 Nov 2026):
flights in and out, a 3-night hotel, temples, food, a Nikko day trip, the
Ghibli Museum in Ideas and a short description, in yen, starting 30 days
after the day it was made. It is given once, ever:
`travel_sample_given` remembers, so deleting it means it never comes back.

## The trip page

- **At `/trips/<id>`**, on the shell's shared three-column layout
  (`src/components/shared/three-panels.tsx`), the same one Contacts uses.
- **Left panel:** the trip itself ([The trip's left panel](the-trip-panel.md)).
- **Middle panel:** the schedule ([The day board](the-day-board.md)). Board
  is the first view. Its columns are Ideas, then Day 1, Day 2 and so on, one
  per day of the trip. Each column's "+" opens New activity already set to
  that day, and the header's "+ Add" → New activity opens the same dropdown
  on the day being looked at (see "+ Add" in [The day board](the-day-board.md)).
- **Right panel:** the open activity ([Activities](activities.md)). The bin
  icon moves it to the trip's bin.
- **The open activity is in the address**, `?open=<id>`, so a reload or a
  pasted link opens the same one. On arrival with nothing open, the first
  activity of Day 1 opens (Ideas count last), so the right panel is never
  empty. A trip with no activities says how to add one.
- **`?note=<id>` opens with that note showing** in the left panel, as a
  pinned note pressed on the Trips dashboard does. The address lets it go
  once it is shown, so a reload keeps the description.
- **`?day=12` opens on that day** (see [The day board](the-day-board.md),
  "Opening on a day"), and the address lets it go the same way.
- **The page remembers where it was** per trip, in this browser: arriving at
  the bare address puts back the open activity and the view.
- **Rate the trip** is in the trip's ⋮ menu, after the line, and opens from
  nowhere else (Tyler, 5 Nov 2026: "Only from the menu"). It walks through
  every card that can be rated and has no rating yet, one at a time in the board's
  order with Ideas last, then each [repeat](repeat-activities.md) once. A card can be rated once it is marked Done or its day is
  over, the same rule as the stars on the activity (`canRate`). Each shows its picture, name and day, 1 to 5 stars, Would go
  again and Save to Places (Travel features 11, part 34), each saved as it's picked. A place
  already saved shows ticked, unticking moves it to Places' Bin, and a repeat has no such tick.
  Then Next (Skip before rating) and Back,
  which wait for that save.
  The walk is the cards unrated when it opened, so Back reaches a card just
  rated. The last step keeps Back and says "6 rated, 2 skipped", or "All 8
  rated". With none left to rate it says "Every activity that can be rated has a
  rating.", and with none that can be rated yet, how a card gets there
  (`src/components/travel/rate-trip-dialog.tsx`).
- **Opening an activity doesn't reload the trip.** The route's loader ignores
  the address's search, so only a saved change reloads it, or coming back to the
  page, next.
- **A saved change reads the trip alone.** Your saved places and the places
  from your other trips are read when the trip opens and kept in the browser.
  They are read again only after a change that can change them, such as Save
  to Places, and when you come back to the page ([Speed](speed.md)).
- **A trip left open catches up by itself.** Coming back to its tab or window, or
  getting the signal back, reads the trip again. What was changed on another
  device shows, and Today moves to the right day. The tab, the open activity and
  where the board stands all stay.
  - Read less than a minute ago, the trip isn't read again, so going back and
    forth between two tabs reads it once. The signal coming back always reads it.
  - It waits while something is being dragged, a box is being typed in, a note
    was typed in within the last 2 seconds, a change is being saved, or a window,
    menu or list is open. Then it reads.
  - A read that fails says nothing and keeps the page. The next return tries
    again. Today moves on all the same.
  - Google is asked for nothing it answered already. Travel times are kept while
    the page is open.
  - The browser tab keeps the trip's old name, when that was changed elsewhere,
    until the page is next loaded.
  - The code is `src/components/travel/use-caught-up.ts`, and
    `use-trip-action.ts` counts the changes being saved.

## The left menu

A background job adds a Travel section with Trips to the members' menu and
each workspace's menu, once each, and writes down that it did in
`travel_navigation_added` (`src/server/travel/navigation.ts`, copied from
Project's). An admin who removes the link in Settings keeps it removed.

## Where it lives

- **Tables:** `drizzle/0098_travel_trip_planner.sql`, described to the query
  builder in `src/server/travel/schema.ts`. All of Travel's tables are in that
  one file: trips, activities, activity types, files, checklist items, journal
  entries, saved places, Google travel times, the sample trip marker and the
  menu marker.
- **Server code:** `src/server/travel/`. Endpoints: `src/lib/api/travel/`.
- **Screens:** `src/components/travel/`, routes in `src/routes/_authenticated/trips/`.
- **Remembered layout keys:** `src/lib/travel/panel-keys.ts`, Travel's own,
  because the shell's key list is a shell file.
