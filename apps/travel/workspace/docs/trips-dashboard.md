# The Trips dashboard

`/trips`, reached from Trips in the left menu's Travel section, is one
three-panel dashboard laid out as the Admin dashboard and the CRM are.

## Tyler's rules

His words of 12 Nov 2026. They outrank the code.

- **One dashboard:** "We need to consolidate and reorganize the trips
  dashboard. It needs to be one cohesive 3 panel design. The left panel can
  have the dashboard block that list Overview widgets, trips, places."
- **Every value in a table changes in its cell:** "All table cols should be editable to
  change its value" (31 Dec 2026).
- **Header buttons stay out of dropdowns:** "Search and mass select as well as
  bin is no longer goes into the dropdown." Search and Mass select are buttons
  of their own, and the Bin is a tab.

His picks of 23 Dec 2026, for Places (Travel features 7):

- **Several Maps links in New place:** "Same box takes many".
- **What Been here asks about when you went:** "Nothing, just the tick".
- **Where a place ticked Been here shows:** "Saved and Been".
- **Country and city in Filter's Group:** "Country, cities inside".

His picks of 26 Dec 2026, for countries (Travel features 8):

- **What the World map colours:** "Been and planned".
- **Where the World map goes on Overview:** "Replace Map at the start".
- **A trip through two countries, in Past by country:** "Under both".

The rules of 12 Nov 2026 replaced the one of 6 Nov 2026 that the Trips table
stays a table. The table is still there, as the middle of the Trips section.

## The left panel

- **It is the shell's own left panel,** the one Admin and the CRM have, so a fix
  there reaches it ([Three-panel pieces](../../../../docs/shell/three-panel-pieces.md)).
- **The header** has the collapse button, "Trips", a + and the ⋮:
  - **The +** is New trip, or New place while Places shows. A panel too narrow
    for both has it as the ⋮'s first row.
  - **The ⋮'s Settings tab** has the page's Cover photo and
    [Activity types](activity-types.md), which each open inside the same box, and
    Lock blocks at the foot.
  - **Its Widgets tab** has Overview's rows and spots.
- **With no signal** the + and the ⋮ go, and the page only reads.
- **The page** under it is each person's own, written on like any page in the
  design, with the basic "/" blocks and two of Travel's own. A save that fails is
  tried again, as an activity's notes are ([Activities](activities.md)). The two:
  - **Dashboards** is fixed. It can't be deleted, the server puts it back at
    the top of a page saved without it, and its ⋮ moves it up and down.
  - **Tags** lists every tag on the person's trips with how many trips carry
    it. Pressing one opens Trips narrowed to that tag; pressing it again lets
    it go. It took the place of the Trips table's tag dropdown.
    - Right-clicking a tag, or its ⋮, has Rename and Delete. The ⋮ opens the
      shell's menu of actions (`FoldingMenu`). It takes the
      number's place while the tag is pointed at or reached by keyboard, and
      always on a phone. Both change every
      trip that has the tag, Archived and the Bin included, so a trip put back
      later has the new name. Only your own trips change.
    - Rename opens a small dropdown where you clicked, and Enter saves. A name
      another tag already has asks first, such as "Join Beach with Seaside?",
      and a trip that had both keeps one, spelled as the tag already there.
      Changing only the capitals, "beach" to "Beach", doesn't ask.
    - Delete asks first and deletes no trip.
    - Neither can be undone, so each says how many trips change: Delete in its
      question, Rename behind the "i" beside its title. That counts the Bin,
      which the number beside the tag leaves out: "3 trips (1 in the Bin)".
    - A Trips table narrowed to the tag follows its new name, or shows every
      trip again after Delete. With no signal a tag has neither.
- **A new page** starts with Dashboards, then Tags.
- **While the page is read,** or when it could not be, the Dashboards block is
  drawn on its own, since it is the only way between the sections.

### The Dashboards block

- **Its rows** are Overview, Trips and Places:
  - Overview has no count. Its widgets were counted until 12 Nov 2026, and
    "Overview 7" beside "Trips 1" read as seven trips.
  - Trips counts the upcoming trips.
  - Places counts the saved places.
- **Its ⋮** has an eye on Trips and on Places to hide or show each, and a grip
  to drag them into another order. Overview always shows and stays first. A
  hidden section keeps its row while it is the one showing.
- **What is hidden and the order are each person's own,** kept with their
  page, so they follow them to another browser.

## Overview

Overview's widgets sit straight on the dashboard, beside the left page, in
the shell's grid of up to two rows. Overview has no right panel. Each widget
shows once, and each person's layout is their own. A widget's ⋮ and an empty
spot change it, and so does the left ⋮'s Widgets tab.

The gap under a top widget is dragged up or down to change its height, and the
gap between two columns is dragged left or right to change their widths. Both
are saved with your layout, and the rules are the shell's, in
`docs/shell/admin-blocks-and-widgets.md`. On a short widget the two maps shrink
to fit, and Next trip, Next trip's money and the small card on a clicked pin
scroll.

- **The layout to start with:**
  - Top row: Next trip, World map and Year. The World map took Map's place on
    26 Dec 2026, since it needs no Google key. Only someone who has never
    changed their Overview gets the new start; a saved layout stays as it is,
    and Map is still there to add.
  - Bottom row: Must do, Weather, Holidays and Best rated.
- **Next trip:** the trip that's on today, with "Day 2 of 4" and Open today, which
  always opens the Board on today with no filter.
  When none is on, the soonest dated trip still to come, with its countdown
  and Open trip, which opens the trip where it was left. Archived trips and the
  Bin are left out.
  - With only undated trips to come, it names the first one under Upcoming's
    No dates, such as "Lisbon needs a start date", with a date box that saves one and Open trip.
    With no signal the box isn't there. Must do,
    Weather, Holidays and Next trip's money say the same line without the box. No weather is
    read for it.
  - With no trip to come at all, it has a New trip button, whose form opens
    right there on Overview. With no signal the button isn't there.
- **Map:** the map that sat above the Trips table, with Destinations and Been as tabs in its
  heading. They are pills or underlined, as Settings → Styling → Dashboard tabs says.
  - Destinations pins each trip's destination. A pin shows a small card with the trip, where it
    goes and Open trip (Travel trips 4, part 14; it opened the trip at once before).
  - Been pins every activity marked Done, and a pin shows a small card with the
    place, its trip, its stars and Open trip. The clicked pin is bigger.
  - Been also pins every saved place ticked Been here, unless a card's pin is
    already the same place. Its small card says "Before Travel" and has Open
    in Places.
  - It opens on the pins of the last visit and puts the new ones in their
    place once they are read. A read that fails keeps the old pins, with the
    error and Try again above them.
  - It needs `GOOGLE_MAPS_BROWSER_KEY` ([Outside services](outside-services.md)),
    and loads Google Maps only while the widget is on Overview.
- **World map:** every country, with where you have been in the strong colour,
  the countries on trips still to come in a lighter one, and the ones marked
  Want to go in violet, since amber is a booked trip's dot (Tyler, 26 Dec
  2026). It needs no Google key.
  - **Been** is exactly what the Countries widget lists, so the two always show
    the same number. **Planned** is the countries of every trip that hasn't
    ended and isn't archived or in the Bin: its destination's, and any its
    cards' addresses name. A country that is more than one of these shows as
    Been first, then Planned, then Want to go. The rules are
    `beenFromPlaces`, `withMarkedBeen` and `mapStatesOf` in
    `src/lib/travel/trips-lists.ts`.
  - Pointing at a country names it, such as "🇯🇵 Japan · Been". The key under the
    map counts each colour.
  - **Clicking a country marks it** Been or Want to go, for a country you went
    to before Travel or mean to see. Clear takes the mark off. A country that is
    Been because of your places says so, such as "Been, from 4 places", with
    nothing to clear: untick the places to change it. The colour changes at
    once, and goes back with the reason if it can't be saved.
  - **The same menu lists the trips to come** to that country, the soonest first
    and undated ones last, and a click on one opens it.
  - **Find a country** does the same from a list you type into, for the
    keyboard, a phone, and countries a dot wide. The up and down arrows move
    through the matches, and Enter takes the marked one, the first until it is
    moved.
  - 72 places too small to draw, such as Singapore, are dots, bigger once
    they have a colour. A Been country whose name Travel doesn't know, or an
    island that isn't drawn, is counted as "1 not on the map".
  - With no signal it only shows.
  - The shapes are `src/lib/travel/world-shapes.json`, 28 KB to load and read
    only while the widget shows. `scripts/world-shapes.mjs` made them from
    Natural Earth's free map and says how to make them again. The marks are
    `travel_country_marks`, one row per person and country
    (`drizzle/0141_travel_country_marks.sql`).
- **Year:** the year's months across the top and each dated trip as a bar
  across its days. A bar opens its trip, and the arrows step a year at a time.
  Pressing the year between the arrows goes back to the year it opened on.
  - It holds every trip not in the Bin, archived ones too. A right-click on a bar opens the menu
    its row has in the Trips table, without Mass select.
  - Trips with no dates can't be placed, so a line says how many there are.
  - Each bar has its trip's cover, name and dates, starting where the bar does.
    A trip too late in the year for them to fit after its start has them start
    earlier and end at the year's edge, so its name shows (Tyler, 26 Dec 2026:
    "fix both"). A name too long for its room is cut short.
  - Trips share a row only when neither their days nor their words overlap.
  - A thin line marks today while the widget shows this year.
  - Where the twelve months don't fit, this year opens with this month in view
    and any other year at January. Only the widget's own months scroll.
  - It was the Trips table's Year tab until 12 Nov 2026.
- **Must do:** the next trip's cards marked Must do and not done yet, each
  opening on the trip. Every row is on that one trip, so its grey line says
  the day and not the trip's name: "Day 3 · Tue 19 Jan", "Day 3" on a trip
  with no dates, or "Ideas". The Ideas widget covers every upcoming trip, so
  its rows keep the trip's name. Must do's See all opens that trip's List with
  Must do only.
- **A list cut short says so.** Must do, Ideas and Best rated show their first 50 rows, each with
  its type's icon, and a longer list ends with how many it left out, such as
  "12 more".
- **Weather:** the next trip's days with their forecast when they're within 14
  days, or what that time of year is usually like. It is the same reading the
  trip's board shows, and needs the trip's dates and destination. Today's row
  ends with "Today". A click on a day opens the trip's Board on it.
  - When it couldn't be read it says "The weather for Tokyo didn't load." with
    Try again, over any days it does have. "No weather for these dates yet." is
    only for an answer that came and was empty.
- **Holidays:** public holidays that fall on the next trip's days. During the
  trip, the ones already past are left out and today's line ends with "Today".
  Once all are past it says "No more public holidays during Tokyo." A click on
  one opens the trip's Board on its day.
  - "No public holidays during Tokyo." means the lists were read and have none.
    When one couldn't be read it says so with Try again. A country the holiday
    service has no list for is named: "There's no list of public holidays for
    Thailand." With no destination it says there are none to show, and a destination in no known
    country says that.
- **Best rated:** places given stars on any trip, most stars first. See all opens Places on Been,
  in the same order. The server
  sends its 50 rows and the count of the rest, with the countries for Countries
  and the World map, in one small read ([Speed](speed.md)).
- **Countries:** the countries and cities been to, each with its flag, from the
  places marked Done, the saved places ticked Been here and the countries marked
  Been on the World map. One that is there only because you marked it says
  "Marked by you". A Flight card's address never counts, since it is often
  where you changed planes. A country written two ways, "USA" and "United
  States", is one country. The country is the last part of
  the address and the city the part before it, with its postcode and state
  dropped, so "Tokyo 144-0041, Japan" is Japan and Tokyo, "75001 Paris, France"
  is France and Paris, and "Toronto, ON M5V 3L9, Canada" is Canada and Toronto.
  Google sometimes writes a Japanese address the other way round, "Japan,
  〒151-0053 Tokyo, Shibuya", and that is Japan and Tokyo too. A place whose
  address has no comma, or ends at its postcode with no country, is counted as
  having no address, and the widget says
  how many those are. Every city is listed, and the widget scrolls.
- **Today's repeats** (27 Dec 2026, features 09 part 134): what repeats today on
  the trip that is on, untimed first and then by the clock, each with its time and length and the
  round green tick that marks today's one Done. A click on the name opens it on the Board. A
  repeat
  skipped today isn't listed. Its words when empty say whether no trip is on or nothing
  repeats today. The list is `listTodaysRepeats` in
  `src/server/travel/todays-repeats.ts`. It isn't on Overview until it's added.
- **Ideas:** cards still in the Ideas column of upcoming trips, each with its
  trip's name.
- **Money this year:** what the trips that started this year came to, one
  line per currency.
  - It adds each trip's costs on its days, as the Budget block does, so
    Ideas are left out.
  - Each currency is summed apart, since the app keeps no exchange rates. A
    year with a CA$1,200 trip and a ¥80,000 trip shows both lines.
- **Next trip's money:** how much of the next trip's budget is planned, such
  as "CA$1,200 of CA$3,000", with a bar. Over the budget the bar is red and a line says by how
  much. A click opens the trip.
- **Old figures say so.** A widget that has been read before keeps its figures
  when a new read fails, with the error and Try again over them, the World map
  included.

The widgets are listed in `src/lib/travel/trips-widgets.ts` and drawn in
`src/components/travel/trips-overview.tsx`.

## Trips

- **The middle** is every trip of the person signed in, in the dashboard's
  one header and table shape.
- **The tabs** are Upcoming, Past, Archived and Bin, each with its count,
  kept in the address as `?show=past`, `?show=archived` or `?show=bin`.
  Where the middle is too narrow for tabs beside the search and buttons, as on
  a phone, they are one dropdown naming the tab showing.
  - Upcoming is every trip that hasn't ended, trips with no dates included.
  - Upcoming folds into This month (on now or starting this month), Next
    month, Later and No dates.
  - Past folds into years, newest first (Travel features 6, part 16). A trip
    over New Year sits under the year it started. Sorting a column sorts inside
    each year.
  - **A fold left shut stays shut** after another section or a reload, in this
    browser. Each tab keeps its own.
  - Past can fold by country instead, from Filter's Group, A to Z with its flag
    and "No country" last. A trip through two countries is under both, and still
    counts as one trip in the tab's number, Mass select and Select all. Its
    countries are its destination's and the ones its cards' addresses name;
    Ideas and Flight cards are left out. The choice is in the address
    (`?group=country`), so a reload keeps it.
  - **Each tab starts in its own order.** Upcoming and Archived start with the
    soonest trip, and Past with the one that started last. The Bin starts with
    the trip deleted last, so none of its headings has an arrow until one is
    clicked. Until 26 Dec 2026 Past and the Bin started with the oldest.
  - With nothing in it, Upcoming says "No upcoming trips.", or "No trips yet.
    Make one with New trip." to someone with no trips at all.
- **The header,** after the tabs, has:
  - "N selected" while rows are ticked: Archive or Bring back, and Delete; on
    the Bin, Put back and Delete for good.
  - Search: the name, the destination, a tag, or a country the trip goes to, so
    "Japan" finds a trip to Kyoto. The countries are the ones Past folds by, below.
    When it or the Tag filter leaves
    nothing, the line says so with Clear filters beside it, which brings the
    rows back on the same tab. When another tab has a match the line names it,
    such as "No upcoming trips match "kyoto". 1 in Past.", and a click on "1 in Past"
    opens Past with the search kept.
  - Mass select.
  - Filter, with one tag ("All tags" to start), and on Past with Group (By year or
    By country). While no trip has a tag it shows the Tags block's own line and no
    dropdown.
  - New trip.
- **The columns,** each sorting when its heading is pressed. The sort is kept
  in the address (`?order=days&direction=asc`), so a reload keeps it, and it
  carries over from tab to tab:
  - Trip: the cover, name, destination with its country's flag, and tags.
    - The country comes from the destination. One that ends in a country's name,
      "Kyoto, Japan", is that country; otherwise Open-Meteo's place search is
      asked ([Outside services](outside-services.md)). A destination it can't
      place, such as "Paris and London", has no flag.
    - It is kept on the trip (`destination_country`,
      `drizzle/0140_travel_trip_country.sql`), and found again when the
      destination changes. Trips from before 26 Dec 2026 get theirs the next
      time the dashboard is opened with a signal.
    - A flag shows as two letters, such as "JP", on a computer whose own letters
      have no flags, which is Windows.
  - Dates, always whole. A trip with none says None and sorts last whichever way. The column is never
    narrower than "19 to 23 Jan 2027".
  - Countdown, a column of its own (Tyler, 28 Dec 2026: "this should be its own col"):
    "in 12 days", "on now" or "ended yesterday". It isn't sorted by, since Dates is the
    same order.
  - Days and Status, which has the same coloured dot as the right panel.
  - Rating: the average of the stars given to the trip's cards, such as 4.3,
    or "Not rated", the same words as the right panel. Every rating in Travel
    draws one yellow star (`stars.tsx`).
  - The table never slides sideways. As it gets narrower it drops the place and
    tags beside the name, then Rating, Days, Status and Countdown. A phone shows the
    trip alone. The widths are in `COLUMN` in `trips-table-section.tsx`.
  - A cover picture whose address no longer loads shows the plane, as the
    right panel does (`cover-image.tsx`).
- **Every value changes in its cell** (Travel trips 4, part 9). In the Bin and with no
  signal the cells only read.
  - Name, from the cog after it, which shows while the row is pointed at. A click on the
    name itself still opens the trip.
  - Dates has Start date and End date. Days takes a number. Fewer days than the trip has
    asks about the activities on the days that go, as End date on the right does.
  - Status is a list. Countdown has nothing of its own to change, so it opens the start
    date, and Rating, an average, opens Rate the trip.
  - The cells are in `trip-cells.tsx`, with what all four tables share in `cells.tsx`.
- **The ⋮ after the headings** hides and moves the columns. Each person's are their own,
  kept in this browser under `travel-trips`, a name that never changes.
- **Pressing a row** shows its trip on the right, and pressing the row already
  picked opens the trip's page (Tyler, 18 Dec 2026: "When a trip is selected,
  clicking on it again opens up the trip page"). Enter does the same while the
  pressed row still has the cursor.
  - The keyboard works as in every shell list since 31 Dec 2026: Tab stops once
    in the table, the up and down arrows move between rows, and Enter on a row
    is a press on it. Enter on the picked trip is taken by Trips before the
    shell's row hears it (`onKeyDownCapture` in `trips-table-section.tsx`), or
    the page would be opened twice.
  - The first row is picked by itself on arrival, so one press opens its page.
  - Under 1000px one panel shows at a time. A trip picked by itself hasn't been
    seen there yet, so its first press shows the panel and the next opens the
    page. From 1000px the trip is already beside the list, so one press opens
    its page. The shell says which it is (`recordShowsBesideList` in
    `src/lib/layout/wide-screen.ts`). Until 31 Dec 2026 the line was 1280px.
  - With the right panel shut, pressing the picked trip opens the panel, and
    the next press opens the page (Tyler, 27 Dec 2026: "if the right panel is
    collapsed and I click on the middle table item then the right panel should
    open up and not stay hidden"). Enter still goes straight to the page.
  - With Mass select on, a press only ticks, and Enter on a row ticks it or
    takes its tick off. In the Bin a second press does nothing, since the trip
    has no page.
- **The table has no actions column.** A row's right-click menu has Mass
  select, Open trip, Copy, Archive or Bring back, and Delete.
- **New trip** opens its form under the button, and under the + on the left.
  Clicking away keeps what was typed. It asks for the name, destination,
  number of days (1 to 365), currency and an optional start date. With a
  start date picked, End date sits beside it, from the start date to 365 days
  on. Picking an end date sets Days, and changing Days or the start date moves
  the end date. The currency list has a search box and names each
  one, such as "ISK · Icelandic Króna"; the closed control keeps the code.
  - **The currency starts on the one you used last** (Tyler, 24 Nov 2026,
    picked from a round of feature ideas). That is the currency of the newest
    trip you made, archived trips included. The Tokyo sample and trips in the
    Bin don't count. With no trip of your own it starts on US dollars. You can
    still pick another, and trips already made don't change. The rule is
    `usualCurrency` in `src/lib/travel/trips-lists.ts`, read from the trips
    the Trips table already holds, so New trip never waits on the server.
  - **Repeats from your last trip** (27 Dec 2026, features 09 part 135) is a list under
    the rest, with a tick box per repeat of the trip you made last, none ticked. The
    list isn't there when that trip has none, and the Tokyo sample doesn't count.
    What is ticked is copied with its rule, words, photos and checklist, over the whole
    new trip. Its place, "Only in", its Done ticks, its stars and the days it was changed
    on stay behind. A repeat on days of its own isn't listed. A cost comes along only when
    both trips have the same currency. The code is `src/server/travel/repeats-from-last-trip.ts`, and
    the trip and its repeats are saved together or not at all.
  - **"Your places in Kyoto"** is a list above that (Travel features 11, part 33), once the
    destination names a city with saved places in it. Each has a tick, none ticked, and the
    ticked ones go into Ideas in the order listed. A country lists the places in its cities. A
    place that can't be added never stops the trip from being made; an error says so.
  - Create trip goes straight to the trip.
  - "Fill it with a first plan, drafted by AI" opens the trip on a drafted
    plan ([Drafting a plan with AI](drafting-a-plan.md)).
- **Status** is Planning, Booked or Done. A trip turns Done by itself the day
  after its last day.

### The picked trip, on the right

Its header is from Tyler's picture of 12 Nov 2026 ("redesign the right trip
panel"). What is under it is the 3 panel design since 1 Jan 2027: everything Trip
settings holds is a line here that changes where it stands, and what can be done
to the trip is at the foot, so the panel has no ⋮ at its top.

- **The header** sits on a soft sky with the trip's cover as a small rounded
  picture, its name and destination, then the buttons that fold every card and
  hide the panel. The name is written in place, as on the trip's own page: Enter
  or leaving it saves, Escape puts it back, and an emptied one goes back to the
  saved name. It is plain text in the Bin, with no signal, and until the trip is
  read. It has no line under it. The sky fades out behind the first card
  (Tyler, 12 Nov 2026: "remove the border here and make that part
  transparent so we can see the sky background blended in"). How much of it
  shows through that card is Settings → Styling → Panel cards → Opacity.
- **The dot after the name** is the status: blue Planning, amber Booked, green
  Done. A click says which. Amber means Booked and nothing else, so a trip never
  raises the shell's amber "needs a look".
- **A trip opened before shows at once,** from its last read in this browser
  tab, and changes once the new read lands. If that read fails, the error and
  Try again sit under the lines that are already there.
- **The cards,** one under the next: Details, Itinerary and On this trip. Each
  folds from its heading, remembered in this browser for every trip, and takes
  its look from Settings → Styling → Panel cards.
- **Details has three tabs** (Tyler, 1 Jan 2027: "Comb through all apps and find
  all the right panel that has many blocks. Consolidate them into as one blocks
  with 3 tabs that make sense"). Dates and Hours were cards of their own until
  then. The tabs are pills or underlined, as Settings → Styling → Dashboard tabs
  says, and the one picked last is the one every trip opens on.
  - **General:** Status, Destination, Tags, Currency, Getting around, Repeats on
    a trip that has some, Rating and Cover photo. Rating only reads, since it is
    the average of its activities' stars.
  - **Dates:** Start date, End date, Time zone and the countdown, such as "in 67
    days". An earlier End date still asks about the activities on the days it
    takes off.
  - **Hours:** Available time, Weekends, Show times every and Time between
    activities.
  - **What only reads:** in the Bin, with no signal and until the trip is read,
    Details has no tabs. It holds the status, destination, tags, dates, countdown
    and rating, and is the only card.
- **Itinerary is a card of its own,** since days are picked in it.
  - **Repeats** come first in the plan, each one once with its days and time
    ([Repeat activities](repeat-activities.md)).
  - **Itinerary,** a week at a time, as Tyler drew it on 28 Dec 2026 ("Revamp ui"). It
    took the place of a list of every day, which was 105 rows on a trip of 105 days.
    The heading has the number of days at its far right, left off where the panel is
    too narrow for it. The code is `src/components/travel/trip-itinerary.tsx`.
    - "Week 1 of 15" has an arrow back and an arrow on. An arrow keeps the weekday and stops at
      the trip's first and last day, where it goes away and its room stays. A trip
      of one week has no such line.
    - The week starts on a Monday, as on the Board, with room left for the days before
      the trip. Each day has its weekday over its date. The picked one is filled in
      blue, and a dot means the day has an activity. A day with only repeats has none.
      At the panel's narrowest the weekday is one letter. A trip with no dates reads
      "Day" over 1, 2, 3.
    - It opens on today when the trip is on now, and on Day 1 otherwise. Today's date
      is blue while another day is picked.
    - Under the week is the picked day: its date and its day number, its own description
      from the Board, then each activity with its start time or its part of the day. A right-click
      on one opens its own menu, and saves without opening the trip. Today
      reads "Day 2" and the green Today chip in place of its date, as on the Board. A day
      with none reads "Nothing planned".
    - An activity opens on the trip page ("clicking on the activity links to the
      activity page"). "Open day plan" always opens the Board on that day, through
      `?day=`, with the day's first card open when it has one.
- **On this trip has a tab for each thing the trip holds:** Places, Photos and Notes, which
  were three cards until 1 Jan 2027.
  - **Places** (Travel features 11, part 32): a line per type, such as "Restaurants: 4 on the
    trip, 2 saved", with the same numbers as the trip's own lists. A click opens the trip on that
    list. A type with neither is left out, and so are the types hidden in the trip's Places
    block. A trip with no such line has no Places tab.
  - **Photos,** with how many after the tab's name: every photo on the trip's cards, each
    picture once. A photo opens the trip on its card. Six show, then "Show all 12".
  - **Notes,** with how many after the tab's name: the trip's notes, pinned first with a pin. A right-click has Pin,
    Duplicate and Delete. A note opens the trip with that note showing in its left panel, through
    `?note=`, which
    the address lets go once it is shown. Five show, then "Show all 12".
- **The foot** is the shell's (`RecordFooter`). Open trip is its button (Tyler,
  12 Nov 2026: "add a footer button link to the trip"), and its ⋮ has Duplicate,
  Archive or Bring back, Rate the trip, Lock blocks and Delete. An eye beside each
  puts its button in the foot for every trip, and only for the person who clicked
  it. With no signal there is Open trip alone.
- **A trip in the Bin** has no Open trip, since it doesn't open. Its foot has Put
  back and Delete for good.

### The Bin

Tyler, 3 Nov 2026: "A Bin tab".

- **What it holds:** deleted trips, for 30 days, with everything on them.
  Each reads "Goes for good 3 Dec" beside its dates, in the Countdown column, on the reader's own clock,
  as a place in Places' Bin does.
- **Delete** moves a trip there at once, without asking, because the Bin can
  bring it back.
- **Put back** returns the trip as it was, to the tab it came from.
- **Delete for good** asks first, then the trip goes at once with every
  activity and note on it.
- **After 30 days** a binned trip goes for good the next time Trips loads.
- **While it is in the Bin:**
  - The trip doesn't open, and its link answers like a trip that doesn't
    exist.
  - Its phone calendar stops until it is put back.
  - It is off the map and out of Duplicate.
- **Trip settings' Delete** does the same, then opens Trips on its Bin
  tab with that trip open on the right (`?show=bin&open=<id>`), so the page
  shows where it went. Nothing pops up.
- **A binned sample trip** still counts as given, so it never comes back as a
  new sample.

### Duplicate

It was called Copy until 1 Jan 2027, and it is a dropdown that hangs from what was clicked.

- **It asks for a name,** starting as "Copy of Tokyo".
- **The copy keeps** the days, their descriptions, and every activity in its
  place with its type, times, place, links, notes, cost and picture.
- **Bring its repeats** is a tick box, ticked, on a trip that has some.
- **It drops** the dates, Done, ratings, Would go again, the trip's notes and the phone calendar link. The "i" beside its
  name says so: "Dates, Done ticks, ratings and the trip's notes stay with Tokyo."

## Places

The person's places in one list. They were a window behind a button, and a
switch on the map, until 12 Nov 2026.

- **The tabs,** a dropdown where the middle is too narrow, as on Trips. Each
  always shows its count, so every list is read when Places opens:
  - **Saved:** the saved places, newest first.
  - **Go again:** every card ticked Would go again, on any trip not in the
    Bin.
  - **Been:** every place with a card marked Done, on any trip not in the Bin.
    A place visited more than once is one row reading "3 visits · Tokyo · Day
    2", the latest visit, with the stars from the latest visit that has any
    (Travel features 6, part 15). The tab's count and the map's pins count
    places. Two cards are the same place by the rule that keeps a place off a
    trip twice (`samePlace`): Google's id, or the name when either has none, so
    two different places typed with one name join up. Cards with no place never
    join, so two called "Lunch" stay apart. Grouped by trip, a place shows under
    each trip it was on. Go again still lists each card. The rule is `visitRows`
    in `src/lib/travel/trips-lists.ts`.
    - **A saved place ticked Been here** has a row too, reading "Before
      Travel" where a card says its trip. Clicking it opens the saved place.
    - When the same place was also visited on a trip it stays one row, and the
      tick counts as one more visit, listed last (`beenRows`).
    - It has no stars and no date, so "Most stars first" and "Last time you
      went" put it last. Grouped by trip it is under "Before Travel", the last
      fold.
  - **Bin:** saved places deleted in the last 30 days.
- **Every value changes in its cell,** as on Trips, and its own ⋮ hides and moves the columns
  (kept as `travel-places`). The cells are in `place-cells.tsx`.
  - Saved has Name, Address (searched on Google as in the panel), Type and Been. Been on a
    place a trip says he went to opens that trip's card.
  - Go again and Been have Name, Type and Rating, all saved on the trip's card. Trip opens
    the trip and the day it was on.
  - A place kept in both places asks about the other under its row, as the panel does.
- **Saved has a Been column** (Travel features 11, part 28): "Been" with the latest stars when the
  place was visited on a trip, "Been" alone when only Been here is ticked, and None otherwise.
  Where there is no room for the column, as on a phone, it follows the name. Stars
  are still given on a visit, never on a saved place.
- **Under a name** is the first line of the place's notes with words in it (part 18).
- **The header:**
  - "N selected" on Saved (Add to a trip, Change type, Delete) and on the Bin (Put back,
    Delete for good). See "Adding several to a trip" below.
  - Search: the name, the address, its country, or the trip it was on. "Japan"
    finds an address that ends in 日本 too.
  - Mass select, on Saved and the Bin only. Go again and Been are cards on
    trips, changed from the right panel one at a time. The map has no Mass
    select.
  - **A row's right-click menu** has what its right panel's foot has: Google Maps
    when the place has one, Add to a trip when it can go on one, and Delete on
    a saved place. It has Open menu, Call and Copy address too, when the place has them
    (part 22). Saved has Mass select first. Add to a trip opens the
    panel's own box where the click was. The Bin has Mass select, Put back and
    Delete for good. With no signal only Google Maps is left, and a row with nothing
    to offer has no menu. The rule for what can go on a trip is `adderOf` in
    `src/components/travel/place-actions.ts`.
  - **Filter → Trip** keeps the places in that trip's cities (part 27), upcoming trips first, in
    two groups headed "On Japan, 6 days" and "Not on it yet". It works on Saved, Go again and
    Been, as a list, a map or pictures, and hides Group while it is set. A trip with no city says
    so, with Open trip. **Been** has Been or not, Not been yet and Been, on Saved.
  - Filter also has Type (one activity type, or None), Group (by
    trip, by type or by country) and Order (newest first, name, most stars, or
    the last time you went). Saved and the Bin have no trip or stars, so they
    offer only by type, by country, newest first and name. A choice made on Go again or Been is still
    there on going back to it.
  - **By country** has a fold for each country with its count, and inside it a
    fold for each city with its own, both A to Z. A place whose address names
    no country is under "No country", last, and one with a country and no city
    under "No city", last in that country. Order sorts the rows inside each
    city. The address is read as the Countries widget reads it
    (`whereFromAddress`), so the two agree. "Japan" and the same country
    written in Japanese are two folds.
  - A fold left shut stays shut after a reload, in this browser
    (`travel-places-folds`).
  - A search or Type that leaves nothing says so with Clear filters beside it,
    in the list and on the map: "No places have that type." with only a Type
    picked, and what was typed once something is, such as No places match "kyoto". The Trips
    table says "No trips have that tag." the same way. As on Trips, a match on
    another tab is named, such as "1 in Been."
  - The Type column is the activity's own coloured chip, and a grey None for a place with no type.
    A type since removed says Other. Until the types are read the column is
    blank and By type draws no folds. A failed read, of the types or of the
    places, says so over the list and the map, with Try again, and the places
    last read stay under it.
  - List, Pictures or Map, three icons side by side, on every tab but the Bin. Pictures
    (part 20) are cards with the photo, name, city and stars, or the type's icon with no photo.
    See "On a map" below.
  - New place, on Saved. The + on the left has it on every tab, and opens the new
    place on Saved.
- **Pressing a column's heading** sorts by it, and pressing it again goes back
  to newest first.
- **New place** asks for the place, found on Google or typed, a Google Maps
  link, and its type. A place or a link is enough.
  - Create place makes it and opens it on the right, where the rest of it
    goes. Create and add another keeps the form open and empty, and opens
    nothing.
  - A place picked from Google brings its address, website and phone with it.
    It opens at once, and its first Google photo lands a moment later, unless
    a picture was added first. A photo that won't come leaves the picture empty
    and says nothing.
  - Clicking away keeps the place, and opening New place again shows its name in
    the box. Emptying the box lets it go.
- **A Google Maps link in New place** fills the name, type, address, pin,
  website, phone and picture, the way it fills an activity
  ([Activities](activities.md)). A saved place keeps no opening hours.
  - A name typed and a type picked win over the link's.
  - A link pasted into Place moves to the link box.
  - A place already in Places makes nothing: "Fuunji is already in
    Places." A link that can't be read makes nothing and says why. Either way
    New place stays open with the link in it.
- **Several links in the same box,** up to 20, one per line or mixed with other
  text, make one saved place each.
  - They are read one at a time, and New place says "Reading the Maps links: 6
    of 15".
  - A type picked goes on all of them. A name typed is ignored.
  - When every one is made, New place closes and the first opens on the right.
  - When some made nothing it says so first: "Added 3 of 5", "Already in Places:
    Fuunji.", and each link that can't be read with why. Done opens the
    first one made. The links that couldn't be read wait in the box.
  - Closing New place stops the rest and keeps what was made. The links not
    tried yet wait in the box. If the link being read then makes nothing, an
    error toast says why.
  - Google's 100 lookups a day, the limit on fills and the 500 saved places each
    stop the rest, and New place says how many links are left.
- **Adding several to a trip:** tick places on Saved, then "N selected" → Add to
  a trip. It asks for the trip and the day as the single Add to a trip does.
  - The copies go to the end of that day, or of Ideas, in the order the places
    are listed. It is one request (`addSavedPlacesToTrip`).
  - The trip opens on the first copy. Nothing pops up when all of them went on.
    A line about skipped ones is said once the trip is open, since a change of
    address clears an error toast.
  - A place already on the trip is skipped, and a line says so: "4 added. 2 were
    already on Tokyo." With every one there already, nothing is added, Places
    stays, and it says "All 3 are already on Tokyo."
  - Past the trip's 500 activities none are added, rather than some of them.
- **On a map** (Tyler, 24 Nov 2026, picked from a round of feature ideas):
  the Map icon shows the tab's places as pins instead of rows.
  - The pins are the rows the list would show, after the search and the Type
    filter, each in its type's colour. A right-click on a place under the map has the
    same menu as its row. Groups and order don't change the map.
  - Clicking a pin opens the place on the right, as clicking its row does. The
    open place's pin is bigger, as on a trip's Map tab.
  - Places with no map position are listed under the map, under "Not on the
    map, with no address picked from Google", and open on the right too.
  - The list's loading, failed and empty lines show in place of the map.
  - The choice is remembered in this browser (`travel-places-view`). The Bin
    is always a list, whichever is remembered, since its places wait to be
    put back or deleted.
  - Google Maps loads only while the map is showing, so the list spends no
    lookups. The map is made once each time it is opened, and a search, a
    filter or another tab swaps its pins, since making it again is a new map load
    on Google's bill. A search with no match keeps the map, with the line over it.
  - The code is `src/components/travel/places-map.tsx`, with its tests in
    `features-5.test.tsx`.
- **Deleting a saved place** moves it to the Bin without asking.
  - Put back brings it back.
  - Delete for good asks first.
  - A place in the Bin more than 30 days goes for good the next time the Bin
    is opened.
  - Copies already on a trip stay either way.

### The picked place, on the right

It is drawn as an open activity is ([Activities](activities.md)): the header, a Details card
whose tabs are General, Contact and Visits, the Quick notes card, and a footer. A tab with
nothing in it is left out, and a place with one tab has no row of tabs. The panel starts at its top for each place. It has no
map, so a click on a place is never a paid map load. Places' own Map view and Google Maps in
the footer show where it is.

- **The header:** the place's type icon and name. A click on a saved place's
  name turns it into a box.
- **For a saved place,** the lines are Type, Been here, the photo, Address, City, Google rating
  when it has one, Website, Menu, Phone and Google Maps link. An empty one
  says "None" in grey.
  - A click on Type drops the types, and Been here is a tick. The others open a
    small box, which saves as it is left or shut. What each one does is in
    [Activities](activities.md), "Editing a saved place".
  - Menu shows on a Restaurant or a Cafe, and on any place that already has a menu.
  - Google Maps link reads "Paste to fill in". Its box shuts once Fill has worked.
- **One photo** is last in Details. A click on it offers Upload, Unsplash when
  the site has its key, and Remove. With no photo there is an "Add a photo"
  button. One that no longer loads shows the type's icon, and a click still
  changes it.
- **Quick notes** is the last card. Add tips is in the footer ([Activities](activities.md), "Tips by AI").
- **Changing a detail** of a place that is on a trip asks whether to change it there too
  ([Places on a trip](places-on-a-trip.md#two-copies-of-one-place)).
- **In the Bin or with no signal** the lines only read. A line with nothing
  saved is left out, the website, menu and phone are links, and the notes don't
  show.
- **Been here,** a tick on a saved place, is for somewhere visited before
  Travel. It asks nothing else. It changes on the click and goes back if the
  save is refused.
  - The place stays on Saved, reading "Been" there. It also gets a row on Been, a
    pin on both Been maps, and its country and city in Countries.
  - Unticking it, or moving it to the Bin, takes all of those away.
  - "Been here before" on a trip's cards still reads Done cards only.
- **For a card from a trip,** the same lines only read, since the card is
  changed on its trip. Under them:
  - Its stars and Would go again are set here, saved on the trip's card the
    moment they change. Both change on the click and go back if the save is
    refused. Pressing the stars given again takes them away.
  - "Open it in Tokyo, 5 days" opens the card on its trip.
  - Its photo, with whose it is when it came from Unsplash.
  - A place visited more than once has a Visits tab in Details, with how many after
    its name. It lists every visit, the latest first with its stars, each opening its
    card. "Before Travel" is last when the place is also ticked Been here, and opens
    the saved place. The stars and Would go again are the latest visit's. The list was
    a card of its own until 1 Jan 2027.
- **The footer:** Google Maps and Add to a trip as buttons, and Delete in its ⋮. In the Bin it
  is Put back and Delete for good. A row's right-click has the same list.
  - Google Maps opens the place in a new tab.
  - **Start time** shows in Add to a trip's box once a day is picked (Travel features 9, part 44). It
    starts on the time [a place gets](places-on-a-trip.md#the-time-a-place-gets), and lists the
    day's times with the taken ones marked. A hotel asks for nights instead. There is a Must do
    tick.
  - Add to a trip opens a small box with the trip and the day, upcoming trips
    first, then Add. Each trip has its dates under its name, or "No dates", so
    two trips to Tokyo can be told apart. Today is marked while that trip is on. The place is copied to the end of that day, or into the
    trip's Ideas, and the trip opens on the copy.
  - The box starts on the soonest upcoming trip that goes to the place's city, and trips that go
    there are first, saying "Goes to Kyoto" (Travel features 11, part 30). Several places use
    the city most of them share. With no such trip it starts on the one last added to. It is remembered in this browser (`travel-add-to-trip`)
    once an add has worked. A trip that is over, archived, in the Bin or gone
    is dropped, and the box starts on the first one.
  - A place already on the trip is skipped, and the error says where the
    first one is, such as "Haneda Airport is already on Day 1."
  - A card from Been can be added only once it is ticked Would go again, as
    on the trip page. Until then a grey line under Would go again says "Tick
    this to add the place to a trip."

Inside a trip, saved places are in the lists of its Places block ([Places on a
trip](places-on-a-trip.md)).

## Coming back

- **The dashboard goes back to where it was.** Opened at its bare address, it
  returns to the address it last had: the section, tab, search, filters and
  the open trip or place.
- **With nothing open,** the first row opens, so the right panel is never
  empty on arrival. A remembered record that has gone gives way to the first
  row.
- **A tab, tag, filter or search that leaves the open row out of the list**
  opens the list's first row, so the right panel is never left empty either.
  On a phone a row opened that way waits behind its pill; only a row pressed
  brings the right panel to the front.
- **A change that takes the open row out of the list** opens the row after it,
  or the one before it when it was last. On Trips that is Delete, Archive,
  Bring back, Put back and Delete for good. On Places it is Delete, Put back,
  Delete for good, and unticking Been here on Been or Would go again on Go
  again.
  - With several ticked, it is the row after the last of them, and only when
    the open one was among them. Rows in a shut fold are passed over.
  - A refused change moves nothing.
  - Delete in the right panel's footer still opens the Bin on that trip.
  - The rule is `rowAfter` in `src/lib/travel/trips-lists.ts`, used through
    `use-open-next.ts`.
- **On a phone** one panel shows at a time, with a pill for each.
- **A read that fails** says so where the list or widget would be, with Try
  again: the Places list, Map (on either tab), Weather and Holidays. Weather
  and Holidays never say "none" before the answer is in. Overview's middle
  stays empty, with nothing moving, while its layout is read.
- **Older links still land:** `/trips?show=bin` opens Trips on its Bin.
  `/trips?show=year` opens Trips on Upcoming, since Year is a widget now.
- **A word the address gets wrong is ignored,** such as `?section=overview.`
  pasted with its full stop. With nothing else in the address, the dashboard
  goes back to where it was, as at its bare address.

## With no signal

The Trips dashboard opens read only from the last visit's copy, with the "No
signal" line above it ([Working without signal](working-without-signal.md)).

## Where the code is

- **The route:** `src/routes/_authenticated/trips/index.tsx`, with the address
  read by `readTripsSearch` in `src/lib/travel/trips-search.ts`.
- **The frame:** `src/components/travel/trips-dashboard.tsx`, drawn with the
  shell's `useDashboard` and `ThreePanelDashboard`. Hidden and moved columns and
  footer buttons are kept per person in the browser (`arranged-travel.tsx`),
  since members use Trips too and only admins can save the site's settings.
- **The left page:**
    - The Tags block is in `trips-blocks.tsx`. Words whose save was refused are
    held by `use-held-page.ts`.
  - Kept in `travel_trips_pages`, one row per person, with the Overview
    layout and the hidden sections (`drizzle/0126_travel_trips_dashboard.sql`).
- **Countries and flags:** `src/lib/travel/countries.ts` knows every country's
  code, name and flag. A trip's own is found in
  `src/server/travel/trip-destination.ts`.
- **Tags:** `trip-tag-questions.tsx`, `src/server/travel/trip-tags.ts` and the
  spelling rules in `src/lib/travel/tags.ts`.
- **Trips:** `trips-table-section.tsx` and `trip-record.tsx`. What can be done to a trip, from its
  row, the picked trip's foot or its bar in Year, is `trip-actions.tsx`. Opening the next row,
  here and in Places, is `use-open-next.ts`.
- **Places:** `places-section.tsx`, `new-place.tsx`, `places-map.tsx`,
  `place-record.tsx`, `place-details.tsx`, `add-to-trip.tsx` and
  `place-actions.ts`.
  - Been here is `travel_saved_places.been`
    (`drizzle/0139_travel_saved_place_been.sql`).
  - Tests: `features-7.test.tsx` and `trips-lists.test.ts`.
  - Saved places' bin is `travel_saved_places.deleted_at`
    (`drizzle/0126_travel_trips_dashboard.sql`).
- **Overview:** `trips-overview.tsx`, `trips-map.tsx` and `world-map.tsx`, with
  the marks in `src/server/travel/country-marks.ts`.
- **The server:** `src/server/travel/trips-dashboard.ts`, through
  `src/lib/api/travel/trips-dashboard.ts`.
  - Saved places' New place, bin and Add to a trip are in
    `src/server/travel/saved-places.ts`.
- **The sums:** `src/lib/travel/trips-lists.ts`, with its tests beside it.
