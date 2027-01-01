# Places on a trip

How saved places and a trip meet: each place's city, the Places block on the trip's left
page, its lists in the middle, and every way a saved place gets onto a day (Travel
features 11, 30 Dec 2026).

Tyler's words that shaped it:

- "Clicking on here open 2 options in a dropdown, one to search for places in places and the
  other to manually add new one."
- "Add a block called "Places" in trip and list all the places categories, clicking on them
  shows the list of places in that trip".
- Asked what a list holds: "On the trip, then saved ones".

## A place's city

- **Every place records its city,** on a trip and in Places. It comes from Google's answer
  when there is one, and otherwise from the address. "2301 Sannai, Nikko, Tochigi 321-1431,
  Japan" is Nikko, and anywhere in Tokyo's prefecture is Tokyo.
- **A city typed by hand is never read over.** Clearing it reads it from the address again.
- **When the address changes,** the city is read again.
- **Older places** got theirs once, after a page had loaded.
- **Two cities are the same** when the name and the country match, with capitals and accents
  ignored. When either has no country, the name decides.
- **A place with no address** gets the city of the day it is added from, or the one in New
  place's City box.

## A trip's cities

`tripCities` gives the trip's cities in the order they are visited, and the city of each day.
For each day it is, in this order:

1. the city of the hotel slept in that night
2. the city of the day's first place, leaving out Flight and Transport
3. the city of the day before

The destination's own city always counts: "Tokyo, Japan" is Tokyo, "Japan" gives none. A day
with no hotel can't add a new country, so a cafe at home on the way to the airport adds
nothing.

## The Places block

- **Where:** at the top of every trip's left page. It can be moved down and never deleted,
  and "/" doesn't offer it.
- **Its rows** are All places, then one for each type, each with how many are on the trip.
- **Its ⋮** shows and hides rows. Flight, Transport, Work and Other start hidden. What is
  hidden is kept on the block, so Duplicate copies it.
- **A click on a row** opens its list in the middle. The left page stays.
- It works with the description locked.

## A list

- **On this trip** comes first: every activity of that type by day, Ideas last, and each
  repeat once. "Lunch" with the Restaurant type counts, as it does on the Board.
  - The button on the right, such as "Day 2 · 12:00 PM", moves it to another day, to Ideas,
    or off the trip.
  - A move keeps the time when it is free on the new day. Otherwise the place gets a time by
    the rules under "The time a place gets".
- **Saved, not on this trip yet** comes second: saved places in the trip's cities, and places
  from past trips there that were Done or ticked Would go again, with their stars and "Went in
  March 2026". A place shows once, however many visits.
- **While the trip is on,** today's city is first in both groups.
- **A row** shows the city and the first line of the place's notes. The cog after its name
  renames it (Travel trips 4, part 9): on the trip's card, in Places, or on the trip he last
  went there on, whichever the row is. When a copy is kept elsewhere it asks about that one too.
- **All places** leaves out Flight, Transport and Work, and an activity that is only a name
  with the type Other or none, such as "Pack".
- **A place with no city is never lost.** The list ends with "3 saved cafes have no city yet"
  and Show. A trip with no city at all lists every saved place.
- **A search with nothing here** says "2 more in other cities", with Show.
- **The header** has a back arrow to the trip, Search, Select, Filter by city, List or Pictures,
  New place and a ⋮.
  - Select ticks places in the second group, then "4 selected" → Add to a day.
  - List and Pictures are two icons side by side, as in Places. There is no Map here, since the
    trip has a Map tab.
  - New place saves to Places only, with the list's type and the city.
  - The ⋮ has Suggest more with AI on one type's list ([Drafting a plan](drafting-a-plan.md)),
    and Save every place on the trip with how many aren't in Places yet. With neither to offer
    there is no ⋮.
- **Its two groups fold,** and stay as they were left in this browser
  (`travel-trip-places-folds`), on every trip alike.
- **Hotels** read "Days 1 to 3 · 3 nights". A line above says which nights have none yet.
- **A right-click** (press and hold on a phone) has Add to another trip or Add to a day, and
  Google Maps, Open menu, Call and Copy address when the place has them.
- **The right panel** shows the trip's card for a place on the trip, and otherwise the saved
  place as Places draws it.
- **The address keeps the list open** (`list`, `listOpen`, `listQ`, `listCity`), so back and a
  reload stay put. A trip opened again returns to the list or tab it was left on.

## Ways onto a day

- **A free time** on the Board: Your Places, or New activity ([The day
  board](the-day-board.md#the-times)).
- **A day's "+"** and Ideas' "+" have Your Places as well.
- **"+ Add to a day"** in a list, one place or several.
- **The trip's search:** "2 in your Places" sits over the days.
- **Typing in Name** in a new activity: up to four matches under "In your Places". Enter still
  makes exactly the words typed.
- **Add to a trip** in Places, and **Add to another trip** on a card. Both open in the menu
  or footer they were clicked in, not in a window.
- Every one of them has a Must do tick, and copies the name, type, address, city, links, photo
  and notes. None brings stars, a cost or Done.

### The time a place gets

- From a clicked time, that time.
- **A Restaurant** goes at 12:00 PM, or 6:00 PM when lunch is taken, then the next free time.
- **A hotel** asks for nights and gets no time.
- **Anything else** gets the day's next free time.
- On today only times from now on count, by the trip's time zone. A full day gives no time,
  and the place still goes on it.
- Several added together are timed one after another.

## Off the trip

**Take it off the trip** moves the card to the trip's bin and keeps the place in Places. One
not saved yet is saved first. When Places is full the card stays and an error says why. A card
that is only a name has Delete alone.

## Two copies of one place

A trip's card and the saved place are two copies. Changing the name, type, address, website,
menu or phone of one asks about the other, at the top of the panel:

- **On a trip:** "Phone changed on this trip. Change it in Places too?"
- **In Places:** the same about the trip it is on, or "on 2 trips too?". Trips that are over
  are left as they were.
- **Change it too** or **Only here.** A name changed only here makes them two places from then on.
- Notes, the photo, stars, Must do and times never carry over.
- The question goes when another place opens, and a second change replaces it.

A card's panel has an "In Places" line that reads "Saved" or "Save to Places".

## With no signal

A trip opened once with signal keeps its block and lists, to read only. A saved place's notes
show their first line and say the rest needs a signal.

## What it costs to load

500 saved places add 384 KB to a trip's page, 54 KB once compressed. Sorting them takes 1.3 ms.

## Where the code is

- **Cities:** `src/lib/travel/city.ts`, `trip-cities.ts`, `src/server/travel/place-cities.ts`,
  and four columns on `travel_activities` and `travel_saved_places`
  (`drizzle/0148_travel_place_city.sql`).
- **What a list holds:** `src/lib/travel/trip-places.ts` and `place-lists.ts`, read by the
  block, the lists, the searches and the Trips dashboard, so they can't disagree. His places
  arrive with the trip, from `src/server/travel/your-places.ts`.
- **The time:** `src/lib/travel/place-times.ts` and `hotel-nights.ts`.
- **On screen:** `trip-places-block.tsx`, `trip-places-panel.tsx`, `trip-place-panel.tsx`,
  `search-places.tsx`, `add-to-day.tsx` and `use-add-places.ts` in `src/components/travel`.
- **The two copies:** `src/lib/travel/place-copies.ts`, `src/server/travel/place-copies.ts` and
  `copy-question.tsx`.
- **Tests:** `features-11-*.test.tsx`, `add-places.test.ts`, `place-copies.test.ts`,
  `plan-places.test.ts` and the ones beside each file in `src/lib/travel`.
