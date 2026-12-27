# The day board

The trip page's middle panel. Board is the first tab; List, Calendar, Day and
Map show the same activities another way, and the tab picked last is remembered
in this browser.

The header starts with the back arrow to Trips (Tyler, 19 Dec 2026: "move the
arrow icon to the middle tab"). With a side panel hidden, the icon that brings
it back is at that end of the header. On a phone the header's buttons take a
second line when they don't fit.

## Columns and cards

- **One column per day,** Ideas first. Ideas holds places not on a day yet, and
  its cards have no start time.
- **A day's heading** reads "Day 3 · Tue 19 Jan", the date only on a trip
  with a start date (Tyler, 3 Nov 2026: "Move the date here so it'll look
  like Day 3 - Tue 19 Jan"). The date always shows whole. Today's heading has a
  green Today chip in place of its date, folded or not: "Day 7 [Today]" (Tyler,
  27 Dec 2026: "if its today. replace the date with "Today" in green chip").
  Today's date still shows in the lists of days, such as Jump to a day. The
  count of activities and the city line are
  gone ("Remove this text"). The day's description is under it, written in
  place: click it, type, then Enter or click away; Escape puts it back. The
  box closes once the save is in, so a refused save leaves it open with the
  words still in it. The box is as tall as its words and grows while you
  type, so all 200 letters show while it is open; closed, the board still cuts
  it after two lines. It holds no line breaks, so Enter always saves. An
  empty one shows "Add a description" only while the column is pointed at.
  Days no longer have a city; one saved before 3 Nov 2026 is ignored.
- **How full the day is** (Tyler, 5 Nov 2026: "12 hours, warn past it"): a
  thin bar under each day's heading fills with the hours its timed cards
  take, against 12 hours, and turns the warning colour past 12. Pointing at
  it says "7h 30m of 12h planned". Every card on the day counts, whatever
  Filter is showing. An overlap counts once. Cards with no start time or no
  length count as nothing, and so do stays, so a day of untimed cards looks
  empty. Nothing counts past midnight. Ideas and folded days have no bar.
  The sum is `plannedMinutes` in `src/lib/travel/board.ts`.
- **The Done hours are green** (task "Misc 3": "When a task is completed
  change part of this bar to green"; Tyler, 20 Dec 2026: "Done hours"). The
  hours of the day's Done cards fill the bar green from the left, inside the
  grey of the hours planned. Pointing at it then says "4h of 12h planned, 3h
  done". A day of 6 planned hours with 3 done is grey to halfway and green to
  a quarter. Past 12 hours the bar is full and amber, and the green is its
  share of the whole day: 24 planned hours with 12 done is green to halfway.
  Untimed cards add nothing, ticked or not, so a day of them stays empty. The
  two readings are `dayMinutes` in `src/lib/travel/board.ts`.
- **No weather on the heading.** The day's forecast, what a far-off day is
  usually like, and its public holiday moved into each card's ⋮ menu, as a
  Weather row (Tyler, 4 Nov 2026: "remove the weather from the cards (except
  warning) and put it in the 3 dot dropdown right panel"; see
  [Activities](activities.md)). The warnings stay on the cards: "Holiday, may
  be shut" and "Rain on Tue" with its Move button, below.
- **Public holidays** (Tyler, 4 Nov 2026: "Heading + card warning", before
  the heading line moved into the ⋮ menu). On a public holiday in the country
  you are in that day ([Outside services](outside-services.md)), the day's Sight
  and Food cards read "Holiday, may be
  shut" in red, after any opening-hours warning, which comes first. Only
  holidays the whole country keeps count; compact cards leave the line off.
- **Add a day:** the "+" after the last day's column adds one at the end of
  the trip, up to 365 (Tyler, 3 Nov 2026: "Add an + icon here to add a day").
  At 365 it is greyed out, and pointing at it or tabbing to it says "A trip can
  have at most 365 days".
  A day's own menu still adds one after it: Add a day after shows the new day
  once it is there, bringing it into view if it was cut off, and turns empty
  days back on if they were hidden. The limit is `MAX_TRIP_DAYS` in
  `src/lib/travel/rules.ts`, and the database holds the same number (migration
  0138). It was 60 until 19 Dec 2026.
- **Seven days at a time** (Tyler, 19 Dec 2026: "the board should not list all
  the days at once. It should list 7 at a time and infinite scroll and as
  scroll accross"). Seven more are listed as the end comes near, also while a
  card or day is dragged there. A board that opens on today, or is sent to a
  day by Jump to a day or a day's line in Budget, lists as far as that day
  first. The "+" comes after the trip's last day, once it is listed. A phone
  shows one day at a time, as before.
- **A trip over 60 days draws only the listed days near the screen,** because
  a 365-day board drawn whole froze for seconds as a drag began. The others
  keep their place and show only their name until they come near
  (`use-near-days.ts`). A day being typed in, or with a menu open, stays.
- **A card shows everything** (Tyler, 2 Nov 2026): the picture, the type icon
  and name, the start and end time, the nights of a stay, the cost, and the
  stars once rated. A card set outside its place's opening hours says so in red.
- **Shut all day.** A card on a day its place is shut, such as a museum on
  its closed Monday, says "Closed on Mondays" in red whether or not it has a
  start time, with a "Move to Tue" button along its foot (Tyler, 3 Nov 2026:
  "Warning + Move button"). The button moves it to the nearest day of the
  trip the place is open, the later day when two are as near. It
  needs a start date, to know the weekdays, and opening hours on the place.
  A place open on none of the trip's days warns with no button. Compact
  cards leave the line off, to stay one line.
- **Part of the day.** A card with no start time can be set to Morning,
  Afternoon, Evening or Night in its When section (Tyler, 3 Nov 2026: "Add
  Night too"). The card shows it where the time would be, with a sunrise,
  sun, sunset or moon.
- **The order in a day:** Morning, then Afternoon, then Evening, then Night.
  A timed card counts as the part its hour falls in: before 12:00 Morning,
  12:00 to 17:00 Afternoon, 17:00 to 21:00 Evening, after that Night. Inside
  a part, timed cards come first, earliest first, then the untimed ones set
  to that part, in the order they were dragged. Cards with no time and no
  part go last, in dragged order. With no parts set this is the old order:
  timed cards by time, then the rest. Dragging a card somewhere else in its
  day keeps its time or part, so it goes back to its place. Setting a start
  time clears the part. Mass select's Move to Ideas, putting a card back
  from the bin into Ideas, and removing its day to Ideas drop both its time
  and its part; dragging a card into Ideas keeps them, as dragging always
  has.
- **Free time.** Between two timed cards, a line reads "1h 30m free" when the
  first card has a length and the gap is 15 minutes or more, or "Overlaps by
  30m" in red. With Google on and both places picked from Google, the line
  adds the travel time, such as "20m walk", and says "not enough time" when
  getting there takes longer than the gap. Filters hide these lines, because
  the time between two shown cards isn't free when hidden ones sit between.
- **Swap a rainy day** (Tyler, 4 Nov 2026: "From Google's place type"). On a
  day whose forecast is 70 out of 100 rain or more, an outdoor card reads
  "Rain on Tue" with "Move to Thu" along its foot, the same as the closed-day
  button. Thu is the driest forecast day of the trip under 30, the nearer one
  when two are as dry. Only a day spent in the same area counts, so a Kyoto
  card is never sent to a dry day in Tokyo (Travel features 6, part 12). With no
  day that dry, the card
  says "Rain on Tue" in red with no button. A card is outdoors when Google
  calls its place a park, garden, beach, hiking area, zoo, amusement park and
  the like (the list is `src/lib/travel/rainy-day.ts`), so only places picked
  or pasted since 4 Nov 2026 can warn. A shut-all-day warning wins over rain.
- **Rain at the card's hour** (Tyler, 6 Nov 2026: "Card + panel"). An outdoor
  card with a start time reads "40% rain at 2:30 PM" in its time row, from the
  chance of rain in the hour it starts, at 30 out of 100 or more, the same
  rule as the day's own rain line. The hour is the destination's own, read in
  the trip's time zone. Untimed cards, indoor cards and days past the
  14-day forecast show nothing. A card shut that day says that
  instead, and compact cards stay one line. A card on a very rainy day can
  carry both this line and the Move button above. The rule is `cardRainLine`
  in `src/lib/travel/rainy-day.ts`, and Open-Meteo's hourly chances come with
  the daily forecast in `src/server/travel/weather.ts`.
- **Buttons with no words** say their name when pointed at or tabbed to: a
  day's "+" ("Add an activity to Day 3"), the fold arrows, and "Day before"
  and "Day after" on the Day tab and on a phone.
- **Must do** cards carry a flag after the name, on the List, Day and
  Calendar tabs too, and one still in Ideas once
  a dated trip has started reads "Must do, not on a day yet" in red (see
  [Activities](activities.md)).
- **Google's rating** shows on cards whose place came from Google, such as
  "Google 4.6 (2,300) · $$" (see [Activities](activities.md)).
- **Stays** are one card on their check-in day, reading "3 nights" (Tyler,
  2 Nov 2026: "Move to hotel stays into its individual cards", then "One card
  on check-in day"). They used to be a strip across the top of their days.

## Changing things

- **Drag a card** to another day or up and down a day. The column's new order
  is saved in one go. With a search or filter on, the cards it hides keep
  their place in the day: with A, B, C, D and B hidden, dragging D above A
  gives D, B, A, C. A card from another day lands straight after the shown
  card above it, or first when there is none. The rule is `droppedOrder` in
  `src/lib/travel/board.ts`.
- **Drag a ticked card** and every ticked card goes with it, on the Board and
  the List, from however many days (Travel features 6, part 6). The card under
  the pointer shows how many. They land side by side where it is let go, in the
  board's order, except that a card with a start time goes to its place by time.
  One save moves them all; if it is refused, they all go back. They stay ticked.
  Dragging a card that isn't ticked moves only that one.
- **A dropped card or day stays where it was dropped** while it saves. A card
  with a start time goes straight to its place by time. A refused save puts it
  back and the error says why. More can be dragged meanwhile; each drop is held
  until its own save is in (`src/components/travel/use-dropped.ts`). The trip
  page's reload waits for the new trip to arrive, and one asked for during
  another starts after it, or a card could jump back for a moment
  (`src/components/travel/use-trip-refresh.ts`). The Calendar's cards hold the
  same way.
- **Right-click a card** (or press and hold on a phone) for Mass select first,
  on the Board tab ("Hide select" while on), then Open, Duplicate, Move to
  day, Mark done, Mark must do ("Mark not must do" on one that has it), Save
  to saved places, and Delete. The cards on the Calendar and Day tabs have the
  same menu without Mass select, and none with no signal.
- **Move to day** opens its list on the day the card is on, with a tick beside
  it. Clicking that day changes nothing.
- **Done.** The tick in a card's corner marks it done; done cards fade and are
  struck through. The tick changes at once and takes no second click until the
  save is in, so a double-click can't undo it; a refused save puts it back.
- **Nothing pops up after a move, delete, duplicate or copy.** The board
  redraws with the cards where they went. There is no Undo bar (Tyler,
  11 Nov 2026, removing the success toasts and the Undo bars with them): a
  deleted card waits in the bin, and a moved one is moved back by hand.
- **A day's menu** (the ⋮ in its heading) adds a day after it, marks every card
  on it done ("Mark the day done", or "Mark the day not done" when they all
  are, the cards a filter hides included), fills it with
  AI, puts it in its best order, moves it, swaps it with another day, copies its
  cards onto another day, or removes it. Move day to, Swap with and Copy day to
  each fold open into the trip's other days, one list at a time. Once a copied day is saved,
  the board goes to the day it was copied to, unfolding it first. A refused copy
  leaves the board where it was. Removing a day with cards asks
  whether to send them to Ideas or delete them to the bin, and with one card
  it says "it" ("Delete it"). The button pressed
  spins, and the window stays open until the day is gone. The menu counts every
  card on the day, so it still asks when a filter hides them all, and so do Best
  order and Copy day to. Later days move back by one, with their descriptions,
  and a dated trip ends a day sooner.
- **No row in a day's menu is greyed out.** A row that can't run changes
  nothing when clicked and says why in the red error message (Tyler's rule:
  never grey out a button for an idle or empty state):
  - Add a day after, at 365 days: "A trip can have at most 365 days."
  - Mark the day done, on an empty day: "Day 3 has no activities to mark
    done."
  - Best order, with fewer than two: "Best order needs two activities on the
    day."
  - Copy day to, on an empty day: "Day 3 has no activities to copy." On a
    one-day trip: "The trip has no other day to copy to." Move day to and Swap
    with say the same of themselves.
  - Remove this day, on a one-day trip: "A trip needs at least one day."
- **Fill this day** (Tyler, 4 Nov 2026: "Timed, in the gaps") asks AI for
  sights and meals in the day's free time, around what it already holds. The
  free time is every gap of 45 minutes or more between 8:00 AM and 10:00 PM,
  counting a timed card with no length as an hour. The AI is told the day's
  cards, which are Must do, where the night is spent and every place already
  on the trip, and adds 1 to 4 timed cards, with a meal at lunch or dinner
  time when that is free. Each answer is checked: a card outside the gaps is
  dropped, one running past its gap is cut to fit (or dropped when under 30
  minutes would be left), and none overlap. They show first in the Draft a
  plan window, titled "Fill Day 2", to untick or change, and Create adds them.
  A day with no gap says so and asks
  nothing. It needs the trip's destination and an AI key (see
  [Drafting a plan with AI](drafting-a-plan.md)).
- **Best order** (Tyler, 3 Nov 2026: "From the hotel") puts the day's cards
  with no start time and a place from Google in the quickest order to get
  round, in the trip's way of getting around (Trip settings → Getting
  around). The day sets out from the stay where last night was spent, or
  tonight's when there was none, and comes back to tonight's. A stay is any
  card with nights, such as a 3-night hotel checked in on Day 1, which covers
  the nights of Days 1, 2 and 3. With no stay, the first of those cards stays
  first. Timed cards stay where their times put them, and stays and cards
  with no Google place keep their order after the rest. A part of the day
  still wins over the order, so a Morning card stays before an Afternoon one.
  - Up to 8 cards, every order is tried. Past 8, each step goes to the
    nearest card left.
  - The cards change order on the board and nothing pops up. A day already
    in its best order changes nothing. When Google finds no route between two
    of the places, the order still changes.
  - It needs `GOOGLE_MAPS_API_KEY`; without it the toast says Google Maps
    isn't set up. Google charges for each new pair of places: five cards and
    a hotel are 15 pairs the first time, and none after, because every time
    is saved (see [Outside services](outside-services.md)). The time one way
    counts for both ways. One person can order 30 days in 10 minutes.
  - The code is `src/lib/travel/best-order.ts` and
    `src/server/travel/best-order.ts`.
- **Drag a day's heading,** or pick Move day to in its ⋮, to move the whole day
  to another place in the trip. The days in between move along by one, and every
  card on the day goes with it, hotels and flights too, with its description.
  From the ⋮ the board goes with the day to its new place, and a phone, where
  nothing can be dragged, switches to it. A refused move puts the days back.
- **Swap with,** in a day's ⋮, trades two days and leaves every other day alone
  (Travel features 8, part 7): a wet Day 5 for a dry Day 2, with Days 3 and 4
  where they were.
  - Their cards and descriptions trade, and cards keep their start times.
  - **Hotels and flights stay on their day** (Tyler, 26 Dec 2026: "Hotels and
    flights stay"). That is the two types Travel came with, whatever they are
    called now, and any card with nights set. They keep their place in the day.
  - A ticket booked for 2:00 PM on Day 2 moves with its museum. Move that card
    back by hand.
  - Each day in the list has its chance of rain, however small, when the
    forecast reaches it: "Day 2 · Tue 19 Jan · 10% rain". A day spent somewhere
    else, such as Kyoto when this day is in Tokyo, has none, since its forecast
    is for Kyoto. It can still be picked.
  - The board stays where it is. Cards in the bin trade too, so one put back
    finds its own day.
  - The rule is `placeSwap` in `src/lib/travel/trip-days.ts`, which the board
    draws with and the server saves with.
- **The three lists of days open where you are likely to go.** Move day to,
  Swap with and Copy day to each open with the next day in the middle, or the
  day before on the trip's last day, so Day 40's list never starts at Day 1.
- **Fold a day** with the arrows in its heading, or a double-click on the
  heading, down to a thin strip with its name sideways. Fold every day folds them all, and pressing it again unfolds them. Folded days are remembered per trip in this browser.
- **Jump to a day** with the calendar button beside the Ideas bulb, on the
  Board tab (Tyler, 5 Nov 2026: "Day and date only"), and on List, Calendar and
  Photos too. Calendar has it once the trip has a start date. It lists every day as
  "Day 3 · Wed 12 Mar", or "Day 3" on a trip with no dates. Picking one
  scrolls the board to it, smoothly unless the device asks for less motion,
  and opens it first if it was folded. On a phone it switches to that day.
  On List and Calendar it moves that tab's own box to the day, opening it first
  on List; a week already in view on Calendar stays put. A jump belongs to the
  tab it was made on, so going to another tab and back opens where that tab
  normally opens.
  Jump to a day, and Move to day in "N selected", open with today in the middle
  of the list while the trip is on, and at the top otherwise.
- **The Board goes to an activity just added,** once it opens in the right
  panel: from New activity (with a Maps link or without), Paste a booking and
  Saved places. One added to Ideas brings the Ideas column back if it was
  hidden. The Board stays where it is when that column is already in view, and
  when the activity came from the column's own "+" with its day unchanged. A
  phone switches to the day. On another tab nothing moves, and the Board opens
  on that activity when it is next picked. The code is `showLanded` in
  `schedule-panel.tsx`.
- **Hide Ideas** with the bulb before Filter in the header.
  It's lit while Ideas shows and unlit while it's hidden; press it again to
  bring Ideas back (Tyler, 3 Nov 2026: "the eye icon should be an idea kind
  of icon instead", "move the idea icon here").
- **Pin Ideas** with the pin in the Ideas heading, between the bookmark and the
  "+" (Tyler, 27 Dec 2026: "Add an icon to sticky the idea panel ... so that when
  i drag the board, the sticky panel stays"). Ideas then stays at the board's
  left edge while the days slide under it.
  - The days fade out as they reach it (Tyler, 27 Dec 2026: "add a gradient
    shadow effect here so that it the edge of the idea panel is not sharp").
    Most of the fade is in the gap beside Ideas, so a day standing there keeps
    its own edge.
  - Unpin Ideas lets it go. The pin is remembered per trip in this browser, and
    hiding Ideas keeps it for when Ideas comes back. It works with no signal,
    since nothing on the trip changes.
  - Going to a day stops with that day beside Ideas, never under it. A card let
    go over Ideas goes to Ideas, and never to a day hidden behind it.
  - While a card is held over the pinned column the board stays still, except at
    the board's very edge, where it runs back to earlier days.
  - A board under 548px wide has no room for Ideas and a day side by side, so
    there Ideas scrolls as before. A phone has no pin.
  - The rules are `src/lib/travel/pinned-ideas.ts`.
- **Drag empty space to scroll sideways:** pressing anywhere on the board
  that isn't a card, a button or a day's heading and dragging moves the board
  left and right, the way a map pans (task "Misc"). Empty space shows an open
  hand, and a closed one while dragging; a card shows the pointer, since it
  opens on a click.
- **Double-click empty space** to go to today while the trip is on (Tyler,
  27 Dec 2026: "Double tapping on board goes to the currant day and not the
  begining"). Before and after the trip, or with no dates, it goes to the start
  of the board, Ideas, or Day 1 with Ideas hidden (Tyler, 19 Dec 2026: "Double
  clicking on empty area in middle panel jumps the panel to the start of the
  board"). A double-click on a day's heading still folds the day. A phone shows
  one day at a time, so it has no such jump.
- **Compact cards** shows one line per card: icon, time and name. It is
  remembered in this browser. Compact cards and Fold every day float together
  at the board's bottom right (Tyler, 3 Nov 2026: "Move the 2 fold icons to
  the bottom right of the canvas").
- **Mass select** is the Select button right after the search box, on the
  Board and List tabs, and first in a card's right-click menu (Tyler, 16 Nov
  2026: "move the mass select and search outside"; from 6 to 16 Nov it sat in
  the ⋮ after "+ Add"). Pressed, it stays pressed ("Hide select" to a screen
  reader) and shows a tick box on each card, in the card's top left corner.
  The card's text moves over to make room for it, but its picture stays edge
  to edge, with the tick box on top of it (Tyler, 20 Dec 2026: "it pushes the
  image in"; `--card-pad-left` in `board-card.tsx` and `activity-card.tsx`).
  Under 896px wide the word drops
  and the icon stays. Turned on from a card's right-click, that card starts
  ticked; from the button, none is. Leaving the Board tab turns it off. Ticked cards
  gather in the "N selected" button. Its first row is Mark done (Tyler, 4 Nov
  2026: "Mark done / not done"), which reads Mark not done when every ticked
  card is already done, then Save to saved places, Move to day and Delete. Mark done is one request
  the same as the single tick. The cards change on the board and
  nothing pops up.
- **Today.** While a dated trip is on, the board opens on today's column,
  unless it opens with an activity open (next), and marks it with the Today chip. Today is worked out in the trip's time zone, from Trip
  settings, or the reader's own when none is set. A board left open overnight
  marks the new day the next time it is looked at, and doesn't move
  ([Trips and the trip page](trips-and-the-trip-page.md)). Going to a day, on opening
  or from Jump to a day, scrolls the board alone and never the page around it
  (`scrollBoardTo` in `day-board.tsx`).
  Today's column, folded or not, is raised off the board: a white fill (a
  lighter grey in dark mode), a shadow and 4px of lift. Its border is the same
  light one every day has (Tyler, 23 Dec 2026: "replace this border on
  selected date with a shadow bg and raise affect"). The dark border is only
  on the activity that's open.
- **Opening on an activity.** When the trip page loads with an activity open,
  after a click on the Trips dashboard (an Itinerary row, a Must do row, a
  photo or a map pin) or a reload, the board lists that activity's day and
  opens on it, so the ringed card is in view. An activity clicked open since,
  on any tab, takes its place. The one the trip page opens by itself, so the
  right panel isn't empty, never counts. Its day wins over today (Tyler,
  22 Dec 2026, asked which day a reload on Day 3 with a Day 12 activity open
  should show: "Day 12"). A long trip lists as many days as it takes to reach
  it, an idea opens on Ideas, and a phone shows that day. An idea while Ideas
  is hidden has no column to open on, so the board opens on today as it does
  with nothing open. The day is read once
  as the board opens, so
  a card clicked or dragged afterwards never moves the board.
- **List and Calendar open the same way,** each time their tab is picked: on
  that activity's day, then on today, then at the top. A day folded on the List
  stays folded. An open idea takes the List to Ideas; the Calendar has no Ideas,
  so it opens on today. A week already in view on the Calendar doesn't move.
  One function answers for these and the Day tab, `landingColumn` in
  `src/lib/travel/landing.ts`, from what the trip page remembers (`landOn`).
- **Opening on a day.** Open day plan on the Trips dashboard, on a day with
  nothing on it, opens the board on that day, and the Day tab too. The day comes
  as `?day=12`, which the address lets go once it is used, as it does a note. A
  day past the trip's last is ignored.
- **Today in lists of days.** While the trip is on, every list you pick a day
  from marks today's row, such as "Day 3 · Wed 12 Mar · Today": Jump to a
  day, Move to day in Mass select and in a card's right-click, an activity's
  Day line, the List tab's headings, the Day and Map tabs' day pickers, Copy
  day to, and Day in New activity, Paste a booking and Places' Add to a trip.
  The day's name on a phone's Board, the Photos headings, a note's card picker,
  Rate the trip and Draft a plan say it too (Tyler, 26 Dec 2026, picking "Today
  named everywhere"). Only the Bin leaves it out, since its line says where a
  deleted activity was. One function writes the row, `dayLabel` in
  `new-activity.tsx`.

## Search, Filter and Views

- **Search activities** is a box that is always in the header, after "N
  selected" (Tyler, 16 Nov 2026: "move the mass select and search outside";
  from 6 to 16 Nov it was in the ⋮). Escape empties it. In a header under
  672px wide, as on a phone, it is a magnifying glass that opens the box
  with the cursor in it, and the box stays while something is typed.
- The search matches words in a card's name or place.
- **A day whose cards are all hidden** by the search or a filter says "3 hidden
  by the filter", on the Board and the List. "Nothing planned" is only for a
  day that really is empty.
- **No matches:** a search or filter that hides every card says so under the
  header, `No activities match "x".`, with a Clear filters button.
- Filter narrows by activity type, and since 4 Nov 2026 by Done (done or not
  done), Part of day, Place (no place yet), Cost (has a cost or none) and Must
  do (Tyler: "Done or not done", "Part of the day", "No place yet", "Has a
  cost / no cost"). Part of day counts a timed card by its hour, the same
  split the day's order uses. No place yet means no address and no Google
  place. Every filter lives in the address, so a pasted link opens the same
  view, and Clear empties them all. The filters apply to every tab.
- Save as view keeps the filters and search under a name, in the shell's
  saved views, and its line names each one, such as "Food · Not done ·
  Morning". Views opens one exactly as saved. A view whose type was removed
  opens without it and says so.
- **A saved view is on every trip** (Travel features 6, part 10). "Food, not
  done" saved on Tokyo opens on Paris too. Views saved before 19 Dec 2026 stay
  on their own trip; they come last in the list, and their line starts with
  "This trip only". The shell's Views button takes one list with no headings,
  so the words are on each one. Deleting a trip for good deletes only its own
  views. The view showing is remembered per trip, so one opened on Tokyo
  doesn't open by itself on Paris.
- **Empty days** in Filter hides the days with nothing on them, on the Board and
  the List (Travel features 8, part 8). It starts on Show.
  - On Hide, a line under the header says "12 empty days hidden", with a Show
    button that brings them back. On a trip with nothing on any day it says
    "Every day is empty, so none show."
  - A day hides when no card shows on it, so with Food picked too, only days with
    food are left. Today always shows. A day with only a description of its own
    hides like any other (Tyler, 26 Dec 2026), and Show brings it back with the
    description still there. Ideas is not a day and stays.
  - Jump to a day lists only the days showing, and a phone's arrows step over the
    hidden ones. The "+" after the last day is left out, since the day it adds
    would be hidden.
  - A day hides once its last card is dropped somewhere else, not while the card
    is held. A new activity on a hidden day brings the day back, and the board
    goes to it. A card can't be dragged to a hidden day, but Move to day still
    lists every day.
  - It is kept in the address and in saved views, as "Empty days hidden". The
    other tabs show every day and don't count it in Filter's number.
  - The rule is `daysShowing` in `src/lib/travel/trip-days.ts`.
- **Type has "Other or no type"** for the cards the Budget block counts under
  Other (see [Notes and the "/" blocks](notes-and-blocks.md)).

- **Hide past days** in the header's ⋮ leaves the Board and the List starting at
  today (Tyler, 27 Dec 2026: "give me an ability to hide days that have
  passed"). Show past days, in the same place, brings them back.
  - A line under the header says "8 past days hidden", with a Show button. Empty
    days hidden by Filter are counted beside it, on their own.
  - It isn't a filter, so Clear and saved views leave it alone. It is remembered
    per trip in this browser, and each day goes as it passes. The Board and the
    List stay on today as days hide or come back.
  - Before the trip it can be set, and hides nothing yet. Once the trip is over
    every day shows and the row is gone.
  - Something sent to a past day brings the past days back: a new activity, one
    put back from the bin, or a day or its cards moved or copied there. Open day
    plan on a past day shows them for that visit only.
  - A ticked card on a day that hides is no longer counted in "N selected", so
    Delete never takes a card out of sight. The other tabs show every day.
  - The rule is `daysShowing` in `src/lib/travel/trip-days.ts`.

## The other tabs

- **List:** a row per activity, grouped by day with Ideas last. Each day's
  heading is grey 14px text with 10px above and below, bigger than the
  shell's table headings (Tyler, 3 Nov 2026: "this font should be bigger and
  have more spacing", then "make it gray color"). The heading is the day
  alone, with no count after it: the number of activities read as part of the
  date ("What is the 3 for?" ... "remove it").
  Since 6 Nov 2026 it is drawn as Project's list is (Tyler: "The list view
  should match that of the list view of the project app. Add what make sense
  and ignore what doesnt"):
  - **Folding:** pressing a day's heading, or the arrow that shows on
    pointing at it, folds its rows. Folds are kept per trip in this browser,
    apart from the board's folded columns.
  - **The heading's "+"** shows on pointing and opens New activity set to
    that day, or to Ideas.
  - **Each row** is a little tighter: a Done circle that marks it done or not,
    a circle with a tick, green once done (Tyler, 6 Nov 2026: "make the
    checkbox green color", then "just chanbge the color"). It changes at once
    like the board's tick, and the other rows' ticks stay usable while it saves,
    the name, then Time, Type and Cost. There is no Delete column: a row's
    right-click menu, the card's own, has Delete, as the Trips table's rows
    do. A press on the row opens it on the right.
  - **Type changes from its cell:** a press opens your types, and a pick saves.
  - **Sorting:** Activity, Type and Cost sort within each day. Time is the
    day's own order, the board's, and pressing it again turns it round. The
    sort is in the address, so it stays through another tab and a reload. It is
    not a filter: Clear and saved views leave it alone. Sorted by Type or Cost, a
    row with no type or no cost goes last in its day, whichever way the column is
    turned. A cost of 0 is a cost.
  - **Mass select** works here as on the Board, from the Select button or first in a
    row's right-click, which is the card's menu. It shows tick boxes, a tick
    box over the column to tick every row in view, and drag handles. A row
    dragged under another day moves there; a row with a start time
    keeps its place by time. A row goes where it is let go: above the row under
    it, or below it from that row's lower half. With a column sorted, rows don't drag, and a
    line offers "Use the day's order".
  - **Left out from Project:** status, priority, person and due, which a trip
    doesn't have, the count after a heading (Tyler's 3 Nov rule above), and
    the open cog at the end of a row, since a press on the row opens it.
  - The name takes whatever width the other columns leave and cuts a long
    name short, so a row never runs past the panel, at 1440 wide with Mass
    select on too.
- **Calendar:** the trip's dates as weeks, each day listing its activities by
  time. A trip with no start date says so, with a date picker that saves one.
  The weekday names stay at the top while the weeks scroll under them, and the
  first square of each week names its month, such as "19 Jan".
  Pointing at a day of the trip shows a "+" at the right of its number, which
  opens New activity set to that day. It shows on keyboard focus too, and always
  where there is no mouse. Days outside the trip have none, and with no signal
  no day has.
  A card drags onto another day of the trip (Tyler, 4 Nov 2026: "Keep time
  and part"), keeping its start time and part of the day, through
  the board's own move. A drag starts after 8px, so a click still opens the
  card. Only a mouse drags, so a finger always scrolls. Dates outside the trip
  take no drop. The week is never narrower than 720px: in a narrow panel, as
  on a phone, it scrolls sideways and each card's name sits on its own line
  under its time.
- **What a filter hides.** With a search or Filter on, Board, List, Day and
  Calendar say "2 hidden by the filter" on each day it applies to, whether the
  day still shows other cards or none. Map says it beside the day picker, for the
  days showing, and Photos at the top, for photos.
- **Day** (Travel features 6, part 9): one day with its hours down the side.
  - The day is picked from a list or with the arrows either side of it, and
    stays picked while you look at another tab. An activity clicked open after
    that takes its place: the tab opens on that activity's day. With neither, it
    opens on today during the trip, otherwise on Day 1, and so it does after an
    idea is clicked. While the tab shows, only its own list and arrows change the
    day, so deleting or moving the open activity never does. It opens scrolled to
    the day's first timed card, or to the morning.
  - A card with a start time is a block as tall as its length, or an hour when
    it has none. Cards that overlap sit side by side. One that runs past
    midnight stops at the bottom of the day.
  - Dragging a block changes its start. Dragging its bottom edge changes its
    length. Both move in 15-minute steps, and the block shows its new times as
    it moves. The times are the card's own, so the Board shows the same ones.
  - Cards with no start time, and stays, sit in a strip above the hours. One
    dragged down takes the time it is let go at, and loses its part of the day.
    A stay stays in the strip, showing that time. While a card in the strip
    has no time, the strip starts with a grey line, "No time yet. Drag one
    onto the hours." With a finger or with no signal it reads "No time yet."
    alone, because nothing drags there.
  - Only a mouse drags, as on the Calendar tab. On a phone a tap opens a card
    and a finger scrolls, and times change from the card's ⋮.
  - It shows no travel times. The search and Filter apply, as on every tab.
  - The code is `trip-day-view.tsx`, with its rules in
    `src/lib/travel/day-hours.ts`.
- **Map:** the activities picked from Google as numbered pins, one colour per
  day, joined in the day's order by a straight line in the day's colour
  (Tyler, 3 Nov 2026: "Straight lines", free, showing the order only), with a day picker. Its last row is Ideas, which
  shows the places in Ideas as grey numbered pins with no line. Every day leaves
  them out. What is picked stays
  picked while you look at another tab, until you leave the trip. Clicking a
  pin opens the activity, and the open activity's pin is bigger and over the
  others (Travel features 6, part 11). The map is made once each time the tab
  opens, and a filter, a new day or a changed activity swaps its pins and lines
  on that one map, since making it again is a new map load on Google's bill. It
  moves to fit only when a pin comes, goes or changes place. Activities with
  no Google place are listed under the map, each with its day at the end of its
  row, such as "Day 4", or "Ideas". The map fills the panel, and that
  list scrolls in a box of its own at the foot. Resizing the panel never draws
  the map again. The map needs
  `GOOGLE_MAPS_BROWSER_KEY`.
- **Photos** (Tyler, 5 Nov 2026: "Cards and notes"): every card's photos and
  every picture in the notes, as one grid with a heading per day and how
  many photos it holds, then Ideas, then "Trip notes" for the pictures in the
  trip's description and notes. Days with no photo are left out. A card's
  photo, or a picture in a card's notes, opens that card. A picture in the
  trip's description or a trip note opens it in the left panel. It follows
  the search and Filter, like the other tabs. Unsplash photos load small; an
  uploaded photo loads as it is. A trip with no photos says how to add one.
  Every photo of the open activity has an outline, a small gap away from the
  picture so it shows on a dark one and a light one. Pictures in the trip's
  notes never have it.
  On a screen under 1280px wide, or with the left panel folded away, the left
  panel comes forward with the note, here and from the Trips dashboard. It does
  so once for each note asked for, so it can be folded away again.
- **Photos opens where the other tabs do:** on the day of what was clicked open
  last, then on today, then at the top. Its headings are only the days with
  photos, so a day with none opens on the next one that has some, or the last one
  before it. Jump to a day moves it the same way. A photo clicked later moves
  nothing.
- **The ⋮ at the end of the header,** after "+ Add" (Tyler, 6 Nov 2026: "The
  3 dots icon is supposed to be here"), says "More for this trip" when pointed at and holds the Bin with how many cards
  are in it, and on the Board and the List, Hide past days. It took the place of the More dropdown (Tyler, 3 Nov 2026:
  "Replace the "More" dropdown with a 3 vertical dot") and sat after the tabs
  until 6 Nov 2026. The header reads: the back arrow, the tabs, "N selected", the search
  box, Select, the Ideas bulb, Jump to a day, Filter, Views, "+ Add", then
  the ⋮. Every button but "+ Add" has the outline look, a white fill and a
  light grey line, as on the shell's CRM header. Every button has the search
  box's 10px corners, and one showing only its icon is a 32px square (Tyler,
  16 Nov 2026: "also need to fix the ui here too").
  "N selected" is as wide as its words. On a phone, the buttons also fill the
  line beside the view's name while cards are ticked, so all of them stay in
  reach.

## + Add

The last button in the header is "+ Add" (Tyler, 3 Nov 2026: "Rename the
"new activity" button to "+ Add" clicking on this opens a dropdown to give me
3 options: New activity, Paste a booking, Add to calender").

- **New activity** opens the New activity dropdown in the same place, with
  the cursor in Name. On the Day tab, Day is set to the day showing, and on the
  Map tab to the one picked, or Ideas. Anywhere else it is today's day while the
  trip is on, and Day 1 before it, after it, and on a trip with no dates. A
  day's own "+" still opens on that day.
- **Paste Maps links** opens a window that takes up to 20 Google Maps links
  at once (see [Activities](activities.md)).
- **Saved places** opens the Saved places window (see
  [Activities](activities.md)), the same one the bookmark on the Ideas column
  opens, so it is still reachable with Ideas hidden.
- **Draft a plan** asks AI for sights and meals on each empty day (see
  [Drafting a plan with AI](drafting-a-plan.md)).
- **Paste a booking** opens its window ([Booking emails](booking-emails.md)).
- **Add to calendar** opens the phone calendar window
  ([Phone calendar](phone-calendar.md)).
- In a narrow panel the button is the + alone.
- The menu is as wide as its longest row (Tyler: "Too much space here"), and
  so is the ⋮ after it. Both, and each day's ⋮, are menus of actions, drawn by
  the shell's `folding-menu.tsx`. The settings menus (Trip settings and an
  activity's ⋮) are the tabbed menu of grouped rows instead (see
  [Activities](activities.md)).

## The bin

Deleted cards and deleted trip notes (Travel features 4, part 6; see
[The trip's left panel](the-trip-panel.md)) stay in the trip's bin for 30
days, newest first, then go for good when the bin is next opened. Put back
returns a card to the end of its old day, or to Ideas when that day no longer
exists, and a note to the notes list. An activity put back opens in the right
panel and the Board goes to the column it went to, bringing Ideas back if it was
hidden. A note put back opens in the left panel. The window stays open. With two
rows or more, "Put all back"
at the left of the window's foot returns every activity and note in one go,
by the same rules, and opens none of them. It is all of them or none: past
the trip's 500 activities or 200 notes nothing moves and the window says why
(`restoreAllFromBin` in `src/server/travel/trip-admin.ts`). A row in its last
7 days starts its grey line with the time left, such as "3 days left · Day 2
· deleted 27 days ago", and "Goes today" on its last day. Delete for good asks on the row itself
("Delete for good" and Cancel), since it can't be undone, and spins until the
row goes. A delete that fails says why and brings Put back again. It
empties one now (6 Nov 2026; before then it didn't ask). The count after Bin
in the ⋮ holds both.

## On a phone

Under 640px wide the board shows one day at a time, with arrows either side of
the day's name and a sideways swipe of 60px or more to move a day. A finger that
goes as far up or down as sideways is scrolling, so the day stays, and so it does
with two fingers or on a page zoomed in (`src/lib/travel/swipe.ts`). The name
carries its date, "Day 3 · Tue 19 Jan", and "· Today" on today. Opening a card switches to the Activity pill.
Moving a card to another day is press and hold, then Move to day. Moving a whole
day is Move day to in its ⋮.
Press and hold opens the same menu a right-click does on a card, on every tab
that has one, on a row of the List and on a trip note (`use-long-press.ts`), because an iPhone sends no
right-click. A phone never folds days, so Fold every day doesn't show there.
Where the middle header is too narrow for Board, List, Calendar, Day, Map and
Photos, as on a phone, they are one dropdown naming the view showing.

## Where it lives

`src/components/travel/day-board.tsx`, `day-column.tsx`, `board-card.tsx`,
`board-actions.tsx` and `schedule-panel.tsx`. The order and gap rules are
`src/lib/travel/board.ts`. Day changes are `src/server/travel/days.ts`.
Fill this day's gaps are `src/lib/travel/fill-day.ts` and its AI call
`fillTripDay` in `src/server/travel/trip-draft.ts`; the rainy-day swap is
`src/lib/travel/rainy-day.ts`; typical weather and holidays are
`src/server/travel/trip-outlook.ts`; the filters are
`src/lib/travel/trip-search.ts` and `trip-views.ts`.
