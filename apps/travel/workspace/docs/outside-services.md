# Outside services

Travel asks outside services for help. Google Maps finds places and travel
times and draws the maps. Unsplash finds free photos. Open-Meteo gives the
weather, what far-off days are usually like, and finds where a destination
is, free and with no key. Nager.Date gives public holidays, free and with no
key. All are optional. With no key, Travel still works and the parts that need the service
fall back or hide.

The server makes every call except drawing a map, and its keys never reach the
browser. A map is drawn in the browser, so it uses a second Google key made for
that, which the page can see.

## The keys

- `GOOGLE_MAPS_API_KEY` is a Google Cloud key. Google charges for it. In Google
  Cloud, switch on two APIs for the key: Places API (New) and Routes API.
- `GOOGLE_MAPS_BROWSER_KEY` draws the maps: the trip's Map tab, Places' Map view
  and the Trips dashboard's Map widget. The browser sees it, so in Google Cloud
  limit it to the Maps JavaScript API and to the site's own address.
  Without it, no map draws. A map whose script didn't load
  says "Google Maps didn't load." with Try again, which loads it afresh with no
  page reload. A map opened while the dashboard is dark uses Google's own dark
  colours. Google sets them only as a map is made, and each map made is a paid
  load, so one already open keeps its look until it is next opened.
- `UNSPLASH_ACCESS_KEY` is the Access Key of a free Unsplash app.

Both go in `.env` locally and in the app's settings on the server. The server
reads them on every call, so a new key works without a restart.

**Only an admin is told which key is missing.** An admin reads that Google Maps
isn't set up on this server yet, with the key's name. A member can't add one, so they read "Maps
aren't available yet.", "Google Maps isn't available yet." or "Unsplash isn't
available yet." The words are in `src/lib/travel/errors.ts`, and who counts as an
admin is `src/components/travel/use-is-admin.ts`.

## Google Maps

- **Place suggestions.** Typing in an activity's place field shows matching
  places under it. Picking one fills in the name, address, map position,
  opening hours, website and phone, Google's rating, number of reviews and
  price, and its kinds of place. A card with no picture then gets the
  place's first Google photo (see [Activities](activities.md)). So does an
  activity made with Paste a booking, and a saved place made with New place or
  given another place while editing it.
- **What a lookup costs.** Google bills a place's details at the dearest
  tier of the fields asked for. Opening hours, website and phone already put
  every lookup in Place Details Enterprise, and the rating, reviews and price
  added on 4 Nov 2026 are in that same tier, so they add nothing per lookup.
  The kinds of place, the photo's name and the parts of the address, which give the
  place's city since 30 Dec 2026, are in a cheaper tier. Downloading
  the photo itself is a separate Place Photos charge, once per card or saved
  place that gets a picture. Google's price list was checked on 4 Nov 2026; it can change.
- **One bill per search.** Google charges the typing and the pick as one
  session. The browser makes a new session for each place picked.
- **Opening hours.** Google's weekly hours are saved as seven days, Sunday
  first. A place open past midnight keeps those hours on the day it opens, so
  a bar open Friday 10 PM to 2 AM is saved on Friday. A place open around the
  clock is saved as 00:00 to 23:59 every day.
- **Travel times.** Between two stops that both have a map position, Google
  gives the time to walk, take transit or drive, in whole minutes.

With no Google key, the place field is a plain text box. The typed words become
the place's name and address, with no map position, hours, website or phone.
No travel times show.

## How travel times are saved

Each travel time is saved in the `travel_route_times` table under both map
positions and the travel mode. A position is rounded to 5 decimal places, which
is about a metre, so the same place always finds its saved time.

- The same two places and mode are asked of Google once, ever.
- Changing an address moves its map position, which is a new pair. Google is
  asked again for that pair.
- When Google finds no route, which happens most with transit, nothing is
  saved. Travel asks again next time.
- Best order on a day's menu asks for every pair of its places at once, four
  at a time, through the same saved times (see
  [The day board](the-day-board.md)).

## 100 Google lookups a day

Tyler, 6 Nov 2026: "100 a day", then "Travel's App settings tab" for the
count, which is a widget since 1 Jan 2027. Google bills every lookup and anyone
can sign up, so each person gets 100 a day, counted from midnight UTC.

- **What counts as one:** picking a place from the search, in an activity, a saved place, New
  place or Paste a booking (Google bills the typing and the pick as one), filling a card or a saved place from a Maps link (its search,
  details and photo together, so 15 links in New place are 15), each place a drafted plan, Fill this day, Fill
  every gap or Suggest Ideas looks up, a place's Google photo, and each travel
  time Google is asked for.
- **What doesn't count:** the typing itself, travel times already saved, and
  everything on a server with no `GOOGLE_MAPS_API_KEY`.
- **At the limit** the person sees "You've used today's 100 Google lookups.
  They start again at 7:00 PM.", with the time on their own clock. The server
  counts a day from midnight UTC and doesn't know that clock, so its own
  sentence ends "Try again tomorrow." and the browser swaps it for the one
  with the time (`googleLimitLine` in `src/lib/travel/errors.ts`). Midnight
  UTC is 7:00 PM in Toronto in winter and 12:00 AM in London, and it moves an
  hour when the clocks change, so the time is worked out each time it shows
  (`googleCountStartsAt` in `src/lib/travel/google-day.ts`). A paste of Maps
  links stops there, on a trip and in New place. Places in a drafted
  plan past the limit are made with their name alone, like a place Google
  can't find, and a place's photo is left off.
- **The count and the check are one statement**, so two lookups at once can't
  both take the hundredth. One row per person per day is kept in
  `travel_google_lookups` (`drizzle/0106_travel_google_lookups.sql`).
- **Google use is a widget on the Admin dashboard's Overview** (Tyler, 1 Jan 2027:
  "convert this in settings to a widget"). It is there and not on Trips because it
  counts everyone on the site and shows their emails, which only admins may see. It
  shows the lookups today, this month, and the five people who used the most this
  month, whatever range Overview is on. An admin adds it from the left ⋮'s Widgets
  tab, since a saved Overview never gets a widget by itself. An old link to
  `/admin/settings/google-use` opens the Admin dashboard. Its
  first line says when the count starts over, on the reader's own clock:
  "Each person gets 100 Google lookups a day. The count starts again at 7:00
  PM." On a
  server with no key it says nothing is looked up yet. When the numbers don't
  load it says so with Try again.
- The code is `spendGoogleLookup` and `loadGoogleUse` in
  `src/server/travel/google-usage.ts`; the widget is
  `src/components/travel/google-use-widget.tsx`, offered in `src/app/options.ts`.

## Unsplash

An "Unsplash" button sits next to Upload for a trip's cover and an activity's
picture. It opens a search that starts from the activity's title or the trip's
destination, with 20 photos a page and a Load more button. A search that
fails shows "The photos couldn't be loaded." with Try again, which runs the
same search again; a reason of the app's own shows in its place when there is
one. A failed Load more keeps the photos already on screen and says why in the
red error message.

A new trip with a destination also gets the top photo for it as its cover,
with no button pressed (see
[Trips and the trip page](trips-and-the-trip-page.md)). That is one search and
one ping per trip made.

Unsplash's rules ask for two things, and Travel does both.

- **Credit under every photo.** The line reads "Photo by Name on Unsplash".
  The name links to the photographer's Unsplash page, and "Unsplash" links to
  the photo's page. Every link carries `utm_source=travel&utm_medium=referral`.
  The `travel` part should match the app name registered with the Unsplash key.
  If the registered name is different, change `UNSPLASH_APP_NAME` in
  `src/server/travel/unsplash.ts`.
- **A ping when a photo is picked.** Picking a photo tells Unsplash it was
  used, before the photo is set. If the ping fails, the photo isn't set and an
  error shows, so a photo is never used without Unsplash counting it.

The server only sends that ping to an `https://api.unsplash.com/` address. Any
other address is refused, so nobody can use the ping to make the server call
somewhere else.

With no Unsplash key, the Unsplash button doesn't show and Upload still works.

## Open-Meteo

- **Weather on each day.** A day of the trip in the next 14 days has its
  forecast in the Weather row of each of its cards' ⋮ menu (Tyler, 4 Nov
  2026, moved off the day's heading): an icon and the high and low in
  Celsius. Further out, or on a trip with no dates, nothing shows.
- **Where the weather is for** (Travel features 6, part 12). Each day uses the
  stay you sleep in that night, or else the day's first card with a place on the
  map, or else the trip's destination. Days within 25km of each other share one
  area, and each area is one request, so a trip round one city asks once. The
  most one trip can ask for is 14 forecasts and 365 archive answers, when every
  day of a 365-day trip is somewhere new, and each answer is kept as below. The
  board doesn't say which city a day's weather is for. A day's public holiday
  follows the same card, below. The trip's own time zone still comes from the
  destination alone. The rule is `src/lib/travel/day-area.ts`.
- **Chance of rain.** When Open-Meteo gives the day a chance of rain of 30
  out of 100 or more, the line ends with it: "18° / 11° · 70% rain". Below 30,
  or with no chance given, the line is as before (Tyler, 3 Nov 2026: "70%
  rain", picked to show only at 30% or more). The chance is Open-Meteo's
  `precipitation_probability_max`, the highest chance in any hour of the day.
- **Rain at a card's hour** (Travel features 4, part 3). The same forecast
  request also asks for `precipitation_probability` for every hour, in the
  destination's own time, so an outdoor card with a start time can read
  "40% rain at 2:30 PM" (see [The day board](the-day-board.md)). It adds no
  request of its own.
- **What far-off days are usually like** (Tyler, 4 Nov 2026: "Usual high,
  low, rain"). A day past the 14-day forecast shows "Usually 24° / 15° · rain 8 of 30 days" in the
  same Weather row, from Open-Meteo's historical archive
  (`archive-api.open-meteo.com`), for the same places. One request covers every
  such day in an area: the same dates in each of the last 10 years whose
  dates, and the 15 days either side, are a week or more in the past. The high
  and low average the 15 days around each date across those years; the rain
  counts the days of 1mm or more in the 31 days around it, scaled to 30. A
  date with under half its history shows nothing.
- **Where a destination is.** The Trips dashboard's Map widget finds each trip's
  destination with Open-Meteo's place search. The same search gives the
  destination's country, for its flag and its holidays, and its time zone, which
  New trip and a change of destination use (see
  [Trips and the trip page](trips-and-the-trip-page.md)).
  - Where it is on the map is kept with the trip, beside the destination it was
    looked up for (`drizzle/0150_travel_trip_destination_point.sql`). New trip
    and a change of destination fill it in. The map looks up only a destination
    it has never placed, five at a time, each once however many trips go there
    (`fillTripPoints` in `src/server/travel/trip-destination.ts`).
  - Until 31 Dec 2026 the map asked about every trip, one after another, each
    time the server had started.
  - A destination that ends in a country's name keeps that country, whatever the
    search says, and the search is asked for the place inside it.
  - A country typed alone is searched by its full English name, since "USA"
    finds a town in North Carolina.
  - A search that failed is asked again the next time the Trips dashboard opens,
    or the map. A place it doesn't know is not.
- **Kept answers.** A place is remembered for a day, a forecast for an hour
  and an archive answer for a day, in the server's memory. A failed
  archive answer is kept 10 minutes, so a page that reloads doesn't ask again and
  again, and Try again asks at once. A place or forecast that failed isn't kept,
  so the next look asks again.
- **A failed answer** shows nothing on the trip's board, because weather is an
  extra there. Overview's Weather widget says it didn't load, so an empty list
  never passes for an answer.
- The code is `src/server/travel/weather.ts`, and `trip-outlook.ts` for what
  days are usually like.

## Nager.Date

- **Public holidays** (Tyler, 4 Nov 2026: "Heading + card warning"). For a
  dated trip, `date.nager.at/api/v3/PublicHolidays/{year}/{country}` gives
  the holidays of each year the trip covers, in the country you are in that day.
  Only those the whole country keeps (`global`) count, so a regional one
  never warns where nothing is shut. Two on one day are joined with "and".
- **Which country a day is in** (Travel features 8, part 5): where you sleep that
  night, or else the day's first card with a place on the map, as the weather
  goes, read from the end of that card's address. When its address names no
  country, the day's other cards are tried, then the destination. Each country
  and year is asked for once, however many days share it. On a trip from Paris to
  London, 6 May 2027 (Ascension Day) is a holiday only on a Paris day. Until
  26 Dec 2026 every day used the destination's country. The rule is
  `countriesByDay` in `src/server/travel/trip-outlook.ts`.
- **Where they show:** the Weather row of the day's cards' ⋮ menu names it,
  and its Sight and Food cards read "Holiday, may be shut" (see
  [The day board](the-day-board.md)).
- **Gaps:** Nager.Date covers about 100 countries. Anywhere else, Thailand and
  India among them, it answers with no list, and a destination Open-Meteo gives
  no country for has none to ask about. Overview's Holidays widget says which of
  these it is, and the board shows nothing.
- **Kept answers:** each country and year for a day, a country with no list
  included. A failed answer is kept 10 minutes, and Try again asks at once. The
  code is `src/server/travel/trip-outlook.ts`.

## Time zones, with no service

The phone calendar needs the time zone where each card is
([The phone calendar](phone-calendar.md)). It is read from a table in a small
package, `@photostructure/tz-lookup`, on the server, so nothing is asked and
nothing can fail. The code is `src/server/travel/card-time-zones.ts`.

## When a service fails

Each call waits at most 10 seconds. A slow or failed answer shows "Google Maps
didn't answer" or "Unsplash didn't answer", with a note to try again in a
minute.

## Where the code is

- `src/server/travel/google.ts` and `src/server/travel/unsplash.ts` make the
  calls.
- `src/lib/api/travel/services.ts` holds the endpoints the screens use. Every
  one needs a signed-in person.
- `src/components/travel/place-search-field.tsx` is the place field.
- `src/components/travel/unsplash-picker.tsx` is the Unsplash button and
  window, and the credit line.
- `src/components/travel/use-travel-services.ts` asks the server once per page
  which services have keys.
