# The day board

The trip page's middle panel. Board is the first tab; List, Calendar, Day and
Map show the same activities another way, and the tab picked last is remembered
in this browser.

The header starts with the back arrow to Trips (Tyler, 19 Dec 2026: "move the
arrow icon to the middle tab"). With a side panel hidden, the icon that brings
it back is at that end of the header. On a phone the header's buttons take a
second line when they don't fit.

## Columns and cards

- **One column per day,** Ideas first. Ideas holds places not on a day yet. An
  idea can hold a start time and a length, such as a show at 8:00 PM, and Ideas
  keeps the order its cards were put in whatever times they have (Travel features
  9, part 64).
- **A day's heading** reads "Day 3 · Tue 19 Jan", the date only on a trip
  with a start date (Tyler, 3 Nov 2026: "Move the date here so it'll look
  like Day 3 - Tue 19 Jan"). The date always shows whole. Today's heading has a
  green Today chip in place of its date, folded or not: "Day 7 [Today]" (Tyler,
  27 Dec 2026: "if its today. replace the date with "Today" in green chip").
  The chip is the shell's (`shared/today-chip.tsx`), in the green every live
  status has, so it is the same chip in every app.
  Today's date still shows in the lists of days, such as Jump to a day. The
  count of activities and the city line are
  gone ("Remove this text"). Under the heading is the day's bar, and under the
  bar is the day's description (Tyler, 27 Dec 2026: "Move discription here"),
  written in place: click it, type, then Enter or click away; Escape puts it back. The
  box closes once the save is in, so a refused save leaves it open with the
  words still in it. The box is as tall as its words and grows while you
  type, so all 200 letters show while it is open; closed, the board still cuts
  it after two lines. It holds no line breaks, so Enter always saves. A
  day with none shows nothing there, and its cards and times come up to the bar
  (Tyler, 27 Dec 2026: "remove the add discription quick edit" and "if theres no
  discription then remove the gap"). Its "+" has Add a description.
  The heading is what drags the day, so the description and the bar no longer
  do. One description can cover several days ([One description over several
  days](#one-description-over-several-days)).
  Days no longer have a city; one saved before 3 Nov 2026 is ignored.
- **How full the day is:** a thin bar under each day's heading fills with the
  hours its timed cards take, against the day's own hours ([The hours of a
  day](#the-hours-of-a-day)), and turns the warning colour past them. It was
  against 12 hours for every day until 27 Dec 2026 (Tyler, 5 Nov 2026: "12
  hours, warn past it"), which 8:00 AM to 8:00 PM still is.
  - Nothing shows on pointing at it (Tyler, 27 Dec 2026: "remove this tooltip"). A
    screen reader hears "9h of 8h planned, more than the day's hours".
  - **Clicking it** opens a small box: the hours of each type, most first, then
    Free and Planned. An overlap makes the types add up to more than Planned, and a
    line says so. Two more lines count the activities with no length and with no
    start time.
  - Every card on the day counts, whatever Filter is showing, and so do the day's
    repeats. An overlap counts once. Cards with no start time or no length count
    as nothing, and so do stays, so a day of untimed cards looks empty. An activity
    before or after the day's hours still counts.
  - A card that runs past midnight counts up to midnight, or up to the day's end
    when the day itself runs past it. Ideas and folded days have no bar.
  - A repeat with "Count in the day's bar" off fills none of it. The box that opens from
    the bar lists its hours apart, as "Not counted".
  - The sum is `dayBar` in `src/lib/travel/day-bar.ts`.
- **The Done hours are green** (task "Misc 3": "When a task is completed
  change part of this bar to green"; Tyler, 20 Dec 2026: "Done hours"). The
  hours of the day's Done cards fill the bar green from the left, inside the
  grey of the hours planned. A screen reader then hears "4h of 12h planned, 3h
  done". A day of 6 planned hours with 3 done is grey to halfway and green to
  a quarter. Past the day's hours the bar is full and amber, and the green is its
  share of everything planned: 24 planned hours with 12 done is green to halfway.
  Untimed cards add nothing, ticked or not, so a day of them stays empty.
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
  At 365 a click says "A trip can have at most 365 days", and so does pointing at it or tabbing to
  it.
  A day's own menu still adds one after it: Add a day after shows the new day
  once it is there, bringing it into view if it was cut off, and turns empty
  days back on if they were hidden.
  Both have a small number box, 1 at first (Travel features 9, part 150). With 3
  in it the row reads "Add 3 days after", and all three go in with one save.
  Enter in the box adds them. Asking for more than fit adds none and says how
  many still do: "Only 3 more days fit. A trip can have at most 365 days." Days
  added in the middle of a description shared by several days have it too. The limit is `MAX_TRIP_DAYS` in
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
  trip the place is open, the later day when two are as near. A day where the
  card's own time is free comes before a nearer one where it is taken. With no
  such day the button is the nearest open day's, and a line under it says
  "1:00 PM taken" (Travel features 9, part 72). Swap a rainy day, below, does the
  same. It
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
  timed cards by time, then the rest. A card let go anywhere but on a time
  keeps its time or part, so it goes back to its place. Setting a start
  time clears the part. A card moved to Ideas by Mass select, from the bin or
  with its day keeps its time and drops its part; dragging one there keeps
  both.
- **The open activity's card** has a stronger shadow and 2px of lift, but for one right
  beside another card (Tyler, 27 Dec 2026: "stronger shadow and raise it up a bit"). It
  moves nothing around it. In light mode it keeps the color it has while shut (Tyler, 28
  Dec 2026: "when selected, dont make gray go darker"). In dark mode, where a shadow barely
  shows, it takes a lighter grey (`OPEN_CARD_CLASS` in `activity-card.tsx`). The Day tab's
  open block looks the same, with 1px of lift, because its blocks touch.
- **Free time.** With the times hidden (see The times), between two timed cards a line reads "1h 30m free" when the
  first card has a length and the gap is 15 minutes or more. An overlap is said
  there too (see Moving and changing times). With Google on and both places picked from Google, the line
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
- **Buttons with no words** say their name when pointed at or tabbed to, such as "Previous day"
  and "Next day" on the Day tab and on a phone. A day's "+" doesn't
  (Tyler, 27 Dec 2026: "Remove the tooltip").
- **The line between two cards** shows only with something to say on it: "1h free"
  while the times are hidden, or the travel time. An empty one was drawn until
  27 Dec 2026 (Tyler: "remove border").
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

- **Drag a card** to another day, onto a time, or up and down a day. The day, the
  order and the time are saved in one go. With a search or filter on, the cards it hides keep
  their place in the day: with A, B, C, D and B hidden, dragging D above A
  gives D, B, A, C. A card from another day lands straight after the shown
  card above it, or first when there is none. The rule is `droppedOrder` in
  `src/lib/travel/board.ts`.
- **Drag a ticked card** and every ticked card goes with it, on the Board and
  the List, from however many days (Travel features 6, part 6). The card under
  the pointer shows how many. They land side by side where it is let go, in the
  board's order, except that a card with a start time goes to its place by time.
  Let go on a time, they line up from there (see Moving and changing times).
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
- **Right-click a card** (or press and hold on a phone) for Mass select first, on the Board tab
  ("Hide select" while on), then Mark done, Duplicate, Save to Places, Add to another trip, Must
  do with a tick on one that has it, and Add tips. Three rows fold open: Days (Move to day, Copy
  to days, Repeat), Times (Set a time, Set length, Lock time, Split in two) and Place (Google
  Maps, Open
  menu, Call, Copy address, each only when it has one). Then Take it off the trip ([Places on a
  trip](places-on-a-trip.md#off-the-trip)) and Delete, which stays in sight when a short window makes the
  rows over it scroll (Tyler, 27 Dec 2026: "right click is missing delete"). The cards on the
  Calendar, Day and Photos tabs, the list under the Map, and the picked trip's Itinerary have the
  same menu without Mass select, and none with no signal. No row opens the card,
  which a click does (Tyler, 28 Dec 2026: "remove the open link").
- **Move to day** opens its list on the day the card is on, with a tick beside
  it. Clicking that day changes nothing. A day where the card's time is taken says
  "1:00 PM taken", and can still be picked (Travel features 9, part 71).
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
  AI, puts it in its best order, sets its hours, locks or clears its times, moves it, swaps it
  with another day, copies its cards onto other days, or removes it. What is about its times folds
  under Times, and the lists of days under Move or copy, one open at a time (Travel trips 4, part
  12). It is as wide as its longest row (Tyler,
  27 Dec 2026: "Reduce the width of this dropdown"). Move day to, Swap with and
  Copy day to each open the trip's other days in a view of their own, in the
  menu's place, with a back arrow that stays on top as the list scrolls (Tyler,
  27 Dec 2026: "make it that it opens its own view with a back button"). Escape
  goes back too, and on the first view it closes the menu.
  Copy day to has a tick box on each day, then "Copy to 4 days" (Travel features 9, part
  148). It is one save, and all of it is refused if the copies would take the trip
  past 500 activities. Repeats aren't copied. Once saved,
  the board goes to the first day it was copied to, unfolding it first. A refused copy
  leaves the board where it was. Removing a day with cards asks
  whether to send them to Ideas or delete them to the bin, and with one card
  it says "it" ("Delete it"). The button pressed
  spins, and the question stays open until the day is gone. The menu counts every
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
  - Lock times and Clear times, on a day with none: "Day 3 has no times to lock."
    With every time locked: "Every time on Day 3 is locked. Unlock times first."
  - Copy day to, on an empty day: "Day 3 has no activities to copy." With no day
    ticked, its button says "Tick the days to copy to first." On a
    one-day trip: "The trip has no other day to copy to." Move day to and Swap
    with say the same of themselves.
  - Remove this day, on a one-day trip: "A trip needs at least one day."
- **Fill this day** (Tyler, 4 Nov 2026: "Timed, in the gaps") asks AI for
  sights and meals in the day's free time, around what it already holds. The
  free time is every gap of 45 minutes or more in the day's own hours,
  counting a timed card with no length as an hour. It asks how many to add
  first. The AI is told the day's cards, which are Must do, where the night is
  spent and every place already on the trip, and adds that many timed cards. Each answer is checked: a card outside the gaps is
  dropped, one running past its gap is cut to fit (or dropped when under 30
  minutes would be left), and none overlap. They show first in a dropdown titled "Fill Day 2", to
  untick or change, and Add puts them on the day.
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
- **Fold all days** is the first row of the header's ⋮, on the Board, and a button at
  the Board's bottom right. Each day goes down to a thin strip with its name sideways,
  and the same row, now Unfold all days, opens them again. Folded days are remembered
  per trip in this browser.
- **Fold one day** with the arrows left of its "+". They show while the day is pointed at
  (Tyler, 27 Dec 2026: "move it back here and make it hover over"), and all the time on a
  touch screen wider than a phone. They have no tooltip (Tyler, the same day: "remove the
  fold tooltip"). The arrows on the strip open the day again. A
  double-click on a day's heading doesn't fold it.
- **Tick whole days** (Travel features 9, part 149). While Select is on, each day's
  heading has a tick box, on the Board, on a folded day and on the List. Ticking a day
  isn't ticking its cards. "N selected" counts both, and has rows for the days:
  - **Move days to** puts them at the start or after the day picked, in their own order.
    Their hours, descriptions, cards and hotels go with them, and their repeats stay on
    their dates, as when one day moves. Places that would change nothing aren't listed.
  - **Copy days to** asks for the first day, "Day 4 to Day 6", and puts them on as many
    days in a row, after what is there. Only places with room are listed. Like Copy day to, it
    leaves repeats.
  - **Remove days** asks once whether their cards go to Ideas or the bin. Empty days go without
    asking. A trip keeps at least one day.
  - A row that can't run says why. A ticked day that a filter hides isn't counted. The ticks
    are by number, so they go when days are added, removed, moved or swapped.
  - Each is one save. The rules are `orderAfterMove`, `movePlaces` and `copyPlaces` in
    `src/lib/travel/trip-days.ts`.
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
  a saved place. One added to Ideas brings the Ideas column back if it was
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
  opens on a click. A drag that starts on a time and goes down marks a stretch of
  the day instead (see Moving and changing times).
- **Double-click empty space** to go to today while the trip is on (Tyler,
  27 Dec 2026: "Double tapping on board goes to the currant day and not the
  begining"). Before and after the trip, or with no dates, it goes to the start
  of the board, Ideas, or Day 1 with Ideas hidden (Tyler, 19 Dec 2026: "Double
  clicking on empty area in middle panel jumps the panel to the start of the
  board"). A double-click on a day's heading does nothing. A phone shows
  one day at a time, so it has no such jump.
- **Compact cards** shows one line per card: icon, start time, length and name, such as
  "10:30 AM · 3h". Where the times are listed the card is as tall as its time, so its line
  leaves the length out. Off, a card shows its start and end. One with no start shows its
  length alone. It is
  remembered in this browser. Compact cards and Fold all days float together
  at the board's bottom right (Tyler, 3 Nov 2026: "Move the 2 fold icons to
  the bottom right of the canvas"), with Fold all times except now between them.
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
  gather in the "N selected" button. Its first row is Mark done (Tyler, 4 Nov 2026: "Mark done /
  not done"), which reads Mark not done when every ticked card is already done. Then Must do, with
  a tick when all of them are, Move to day, Change type, Save to Places, and Delete under a line
  of its own, each with an icon. With cards of
  the same name on different days ticked there is "Make one repeat" as well
  ([Repeat activities](repeat-activities.md)). Mark done, Must do and Change type are one save
  each, however many are ticked. The cards change on the board and
  nothing pops up. Delete is all or nothing: if one ticked card is no longer
  yours to delete, none goes and the error says so ([Speed](speed.md)).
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
- **Today and the days still to come are white** in light mode, and the days gone by are a
  light grey (Tyler, 28 Dec 2026: "upcomming days bg should be white"). Every day of a
  trip with no dates is white. Ideas keeps the grey. In dark mode a day keeps
  its grey once it is over.
- **Cards on a white day are a very faint grey** in light mode, since white ones were lost
  on it (Tyler, 28 Dec 2026: "make bg faint gray color", then "card bg should be even
  lighter"). Ticked, a card is a step darker. Pointed at or open, it isn't.
  Cards on a grey day are white. Both are `WHITE_FILL` in `day-column.tsx`.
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
  `src/lib/travel/dates.ts`, and `useDayLabel` gives it with Date first applied.

## Search, Filter and Views

- **Search activities** is a box that is always in the header, after "N
  selected" (Tyler, 16 Nov 2026: "move the mass select and search outside";
  from 6 to 16 Nov it was in the ⋮). Escape empties it. In a header under
  1024px wide it is a magnifying glass that opens the box with the cursor in
  it, and the box stays while something is typed. It was under 672px until the
  arrows for a week took the room.
- **"2 in your Places"** shows over the days when saved places match too (Travel features 11,
  part 25), up to five as buttons and then Show all. A button opens the days to add it to, and
  Show all opens All places with that search. Only the trip's cities count.
- The search matches words in a card's name or place, and in a day's description
  (Travel features 9, part 107). "visiting" shows every day described as "Mum
  and Dad visiting" with all its cards, whatever they are called. A day found by
  its description alone says "Found by its description" on the Board and the
  List, and Empty days doesn't hide it. The other filters still apply to its cards.
- **A day whose cards are all hidden** by the search or a filter says "3 hidden
  by the filter", on the Board and the List. "Nothing planned" is only for a
  day that really is empty, and on the Board only while the times are hidden.
- **No matches:** a search or filter that hides every card says so under the
  header, `No activities match "x".`, with a Clear filters button.
- Filter narrows by activity types, and since 4 Nov 2026 by Done (done or not
  done), Part of day, Place (no place yet), Cost (has a cost or none) and Must
  do (Tyler: "Done or not done", "Part of the day", "No place yet", "Has a
  cost / no cost"). Part of day counts a timed card by its hour, the same
  split the day's order uses. No place yet means no address and no Google
  place. Every filter lives in the address, so a pasted link opens the same
  view, and Clear empties them all. The filters apply to every tab.
- **Each row of Filter** is its name over its box, as in every other dashboard, and the box says
  "All types", "All costs" and so on until something is picked. The rows scroll over Clear
  and Save as view, which stay in view.
- **Type takes several** (Travel features 9, part 143). Each type has a tick box,
  with "All but this" on its right when pointed at, and always on a phone. It ticks
  every other type.
- **Free time: 2 free hours or more** (part 141) keeps the days with that much free time,
  the number the Calendar tab shows on each date. Today always shows.
- **Weekday** (part 142) has a tick box for each day, Monday first, and one for
  Weekends. It keeps those days, and isn't there on a trip with no dates.
- **Free time and Weekday are on the Board and the List only,** as Empty days is. A line
  under the header says "5 days hidden by the filter" with a Show button. They hide whole
  days, never a card. Jump to a day still lists every day but the empty
  ones, and going to one that is hidden turns off the filter that hides it.
- Save as view keeps the filters and search under a name, in the shell's
  saved views, and its line names each one, such as "Food, Sight · Not done ·
  Morning". Views opens one exactly as saved. A view with a type that was removed
  opens without it and says so. The shell holds 200 characters a value, which is five
  types, so a view keeps more of them as `type2`, `type3` and on (`splitTypes` in
  `src/lib/travel/trip-search.ts`).
- **A saved view remembers the times** (part 144): whether Show times was on, so opening
  one changes that row in the ⋮ too. The line says "Times shown" or "Times hidden".
  Views saved before 27 Dec 2026 leave the times as they are.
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
    hides like any other (Tyler, 26 Dec 2026), unless a search found the day by
    it, and Show brings it back with the description still there. Ideas is not a
    day and stays.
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
  passed"). While they are hidden the same row says how many, "Show 8 past
  days", and brings them back. The line under the header that used to say it is
  gone (Tyler, 27 Dec 2026: "Move this into the 3 dot dropdown middle panel").
  - Empty days hidden by Filter still have their own line under the header, with
    a Show button.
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

## The times

Every day on the Board lists its free half hours, from 8:00 AM to 7:30 PM
(Tyler, 27 Dec 2026: "List the times in 30 minute increments like 8:00 AM, 8:30
AM and I can click on the time to add an activity and I can turn that on and
off").

- **Clicking a time** opens a dropdown there, headed "Day 4 at 1:00 PM" (Travel features 11,
  part 5; it was a box to type a name in until 30 Dec 2026).
  - **Your Places** lists saved places not on the trip yet, that day's city first, then
    the trip's other cities, then the ones with no city. Anywhere else shows only once
    something is typed. Picking one puts it there and opens it on the right. With nothing
    found, "Add it as a new one" keeps the words.
  - **New activity** has Name, Type, Must do, "Save to Places" and "Add to Day 4".
    Enter adds it. "1pm-3pm" in the name sets the time. A Google Maps link, or a repeat such
    as "every day", opens the whole form with the words kept.
  - A hotel asks for nights in place of a time, and says when a night already has one.
  - Escape or a click away closes it, with the keyboard back on the time. After adding, the
    keyboard is on the day's next free time.
  - Tab reaches a day's times once, the arrow keys move between them, and Enter
    opens the dropdown.
  - **Right-click a time,** or press and hold it on a phone, for New activity and New
    repeat, which open the whole form at that time, and Suggest something, which has AI
    name three ideas for it ([Drafting a plan with
    AI](drafting-a-plan.md#suggesting-something-for-a-time)).
- **With the times hidden,** "1h 30m free" between two cards is a button. It opens the
  same dropdown at the time the first card ends.
- **Hide times and Show times** are in the header's ⋮, on the Board only. The
  times show until they are hidden, and that is remembered per trip in this
  browser. With them hidden the Board is as it was before 27 Dec 2026, "Nothing
  planned" and the "1h 30m free" lines included.
- **Which hours** a day lists, and how far apart, is in [The hours of a
  day](#the-hours-of-a-day).
- **Only the free times are listed** (Tyler, 27 Dec 2026: "Only the free
  times"). A card takes its length, or an hour when it has none, and a stay with
  nights takes nothing. A time is listed when it is inside the day's hours, isn't
  inside a card, and has 15 minutes or more before the next one. A card from
  9:15 to 10:15 leaves 9:00 and 10:30 and takes 9:30 and 10:00.
- **A filter or a search never frees a time.** The times are worked out from every
  card on the day, so one a filter hides still takes its own.
- **The order of a day:** cards with no time and no part of the day come first
  (Tyler, 27 Dec 2026: "Top of the day"). Then each part of the day in turn, its
  untimed cards first and then its times and timed cards by the clock. A card
  outside the day's hours still shows. Only the Board draws this order. List,
  Calendar, the Map and the rest keep the saved one.
- **Ideas and a folded day** have no times.
- **A repeat takes its time too,** and sits among the cards by the clock ([Repeat
  activities](repeat-activities.md)). One that can be booked over leaves its times
  listed, with its name faint beside them.
- **Done repeats fold away** into one line at the foot of the day, "2 done". A click
  on it shows them. A Done card of the day's own stays where it is.
- **Dragging the Board** or swiping it on a phone can start on a time, and adds
  nothing.
- **With no signal** the times show as plain words.
- The rules are `freeTimes` and `dayRows` in `src/lib/travel/day-times.ts`,
  tested on their own. The rows are drawn by `day-times.tsx`.

## How the Board looks

Travel features 9, stage 6 (Tyler, 27 Dec 2026). What is chosen here is kept in
this browser, not on the account.

- **Each part of a day has a heading** while its times show: Morning, Afternoon,
  Evening and Night, by the hours in Columns and cards. Clicking one folds that
  part to a line such as "Afternoon, 3 activities, 2h free". A part outside the
  day's hours with nothing in it has no heading.
  - Right-click it, or press and hold, for Fold every morning and Unfold every morning. A day
    added later follows it.
  - **Fold all times except now** is a button at the Board's bottom right (Tyler, 28 Dec
    2026: "collapse all time toggles except for the currant one"). It folds every part of
    every day, and leaves open the part of today that it is right now, on the trip's own
    clock. Another click, now Unfold all times, opens them all.
    - Which part it is now is read at each click. Nothing folds or opens by itself when
      morning turns to afternoon; the next click leaves Afternoon open instead.
    - On a trip that isn't on, it is Fold all times, and none is left open.
    - It shows on a phone too, and not while every day's times are hidden.
  - A card let go on a folded part takes the first free time in it.
  - Dragging the heading to another day moves that part's cards there (see Moving
    and changing times).
- **A card is as tall as the times it takes** (Tyler, 27 Dec 2026: "it should just expand the
  block to fill the time instead"). 4 hours are 8 half-hour lines, and a card with no length
  has an hour's 2. Time past the day's hours counts, up to midnight. A card with more to show
  than its time has room for is taller.
  - **A card little taller than its words** has them in the middle, with the same room above
    and below (Tyler, 28 Dec 2026: "why is the bottom padding bigger than top"): a one-line card
    of up to an hour, and a full one of up to an hour and a half. A longer card has its name at
    the top, and the room under it is its length.
  - **Cards at the same time sit side by side,** each where its own time is, as on the Day tab.
    They show the name over the start time, and a click opens the rest. They are under
    the part of the day the first of them starts in.
  - **Pull a card's top or foot** with the mouse to start or end it on another of the day's times
    (Tyler, 27 Dec 2026: "I want to hover over the edge and drag the activity up and down to fill
    the time"). Nothing is drawn on the edges (Tyler: "remove the knobs"): the pointer turns into
    an up and down arrow there, and "Until 3:00 PM" shows while one is pulled. It is saved once
    let go. It keeps 15 minutes and stays inside the day. A locked card's top doesn't move. On a
    repeat it changes that day alone. A click on an edge opens the card, as anywhere on it. A
    finger scrolls instead, so a phone uses Set length and Set a time. With no signal, or with
    the times hidden, the edges don't pull.
  - **Its photo fills the room under its words** with Compact cards on, or beside another card, from
    4 lines tall (2 hours in half-hour steps). It never makes the card taller. With Compact cards
    off, the photo is on top in its own shape, so a short card with one is taller than its time.
  - **Two cards in a row have 9px between them,** the same as at a card's sides, with Compact cards
    on or off (Tyler, 27 Dec 2026: "gap should be the size spacing as the left and right panel
    inner padding"). An open card right beside another keeps its shadow but doesn't lift, or the
    room would be uneven.
  - A repeat that can be booked over keeps its usual size, because its times are still listed.
  - While a card is dragged it is only as tall as its words, because its times are listed again.
  - With the times hidden there is nothing to be as tall as, so cards keep their usual size.
  - The code is `src/lib/travel/time-blocks.ts`, `src/components/travel/time-blocks.tsx`
    and `use-card-edges.ts`.
- **Today lists its times like every other day,** the ones already gone too. For part of
  27 Dec 2026 those were one line that opened with a click (Tyler: "why is today col
  different"). Today still has its white fill, its shadow and the Today chip.
- **Compact cards** shortens the cards alone. The times stay listed, and so do the
  headings. For part of 27 Dec 2026 it made each run of free times one line that opened with
  a click (Tyler: "Why do I have to click on this to open the times").
- **Times on one day only:** a day's ⋮ has Hide times on this day, or Show times on
  this day while they are hidden. Hide times and Show times in the header's ⋮ set
  every day again.
- **Saturday and Sunday** are a touch darker than the other days: every one in dark mode, and
  the ones gone by in light mode, where a day still to come is white.
  Today still stands out most. The first grey was too dark (Tyler, 27 Dec 2026: "why does
  these 2 days have dark bg color"), so it is now much closer to the other days'.
- **A day's name, hours and bar stay at the top** as a long day is scrolled, and the
  cards go under them. The description scrolls away with the cards. A folded day's
  strip stays in view as well. Pinned, Ideas is as tall as the Board, so its heading
  stays and a card can be dropped on it from the foot of any day.
- **A thin upright line before each Monday** says "Week 3 · January". Week 1 is the
  week Day 1 is in. With that Monday hidden the line goes before the first day of its
  week that shows. It isn't a place to drop a card, a trip with no dates has none, and
  neither does a phone.
- **The two arrows either side of Jump to a day** move the Board back or on by seven
  days, to a day's left edge, stopping at the first and last day that shows. A second
  click within a second counts from the day the first one was going to. A folded day
  stays folded. On a phone they are either side of the day's name.
- **Jump to a day has a month calendar** above its list, open on the month of the day
  in view. Days outside the trip, and hidden ones, can't be picked. A trip with no
  dates has the list alone.
- **Every list of days has a box to type in:** "14 Jan", "jan 14", "14", "Mon" or "day
  14". "14" finds Day 14 first, then the 14th of a month. Enter picks the first one
  listed. It is in Jump to a day, Move to day in a card's menu and in Mass select, Copy
  to days, where Enter ticks the day, and Move day to, Swap with and Copy day to. On a
  phone it waits for a tap, so the keyboard doesn't cover the list. The rule is
  `src/lib/travel/find-day.ts`.
- **What cards show** is a button in the corner of the Board: Photo, Place, Cost, Rating and
  Google's rating. All are ticked at first (Tyler, 2 Nov 2026: "Everything").
  It holds for every trip in this browser. A card's name, time and warnings always
  show. Place is the place's name, or its address when the card is called after it.
  Compact cards leaves all five off at once, so the button goes while it is on.
- **Pointing at a card** shows its Done tick and nothing else (Tyler, 28 Dec 2026: "when
  hover over remove these ui"). It doesn't turn darker, and no box opens with its name and
  time. A click opens the activity, which has everything a one-line card leaves off.
- **Date first** in the header's ⋮ turns "Day 8 · Mon 28 Dec" round to "Mon 28 Dec · Day
  8" in headings and in every list of days. It is off at first and is on every tab, for
  a trip with dates. Today's heading reads "Day 7 [Today]" either way.
- **Right-clicking a day's heading** opens its ⋮ at the pointer.
- **A folded day's strip** has the description after the date, cut short, and pointing at
  it shows all of it.

### One description over several days

- **While a description is written,** a button under it says Show on more days. It saves
  what is typed and asks for the last day. "Mum and Dad visiting", written on Day 9, then
  shows on Days 9 to 14, and the button reads "On Days 9 to 14" and changes the last day.
- **Editing it on one day changes them all.** Clearing it asks "This day" or "All 6 days".
- **The last day it is on has a grip** at the description's right edge. Pulling it
  sideways adds days or takes them off, and the days show the words while it is pulled.
  Held at the Board's edge, the Board scrolls on. It needs a mouse; the button does the
  same without one.
- **A day in the way with a description of its own** is named in a question before it is replaced,
  from the grip and from the button.
- **A day moved or swapped away** keeps the words and is no longer joined to the others. A
  day added between two of them joins. A day dragged in between keeps its own. Once only
  one day is left it is an ordinary description.
- Each day keeps the words and a shared mark in the trip's `dayInfo`. The rules are in
  `src/lib/travel/trip-days.ts`, used by the server and by the Board to draw a change at
  once.

## The hours of a day

A day has the trip's hours, 8:00 AM to 8:00 PM on a new account, unless it is a
weekend with hours of its own or has its own (Travel features 9, stage 5). They
decide which times it lists, where "Next free time" looks, how full its bar is,
which hours the Day tab shows, and when AI plans something. Best order doesn't read
them.

- **Hours in a day's ⋮** sets From and To for that day alone. A flight at 7:00 AM
  makes Day 3 start at 6:00 AM, while the other days keep theirs.
  - The day's heading then says "6:00 AM to 8:00 PM" under its name, and a click there
    opens Hours. A day with the usual hours says nothing.
  - **Same as the trip** takes the day's own hours off. Picking the usual hours by hand
    does the same.
  - **Also set these days** writes the same hours on a stretch, such as Days 4 to 9,
    with one click. Each day keeps its own copy, so changing one leaves the rest.
  - A day that is moved or swapped takes its hours along. Copy day to leaves them.
- **Trip settings** holds the trip's own hours, its weekends', how far apart the times
  are, and the time between activities ([Trips and the trip
  page](trips-and-the-trip-page.md)).
- **Past midnight:** a day can end as late as 6:00 AM the next morning. One that ends at
  1:00 AM lists 12:00 AM and 12:30 AM at its foot.
  - A bar visit added there belongs to that night, not the next morning, and the Board,
    List, the Day tab and the times under a card keep it last on its day. The weather and
    the opening hours read for it are the next day's, and so is its date in a phone's
    calendar.
  - On a day that runs past midnight, "12:30 AM" typed in New activity means that night. On
    any other day it means the start of the day.
  - The time is saved as "24:30", so it needs no field of its own. "00:30" is still half past
    midnight at the top of the day (`drizzle/0146_travel_past_midnight.sql`).
- **A bar over the first time, and one under the last,** make the day longer or shorter when
  the mouse pulls them, a time for each line's height (Tyler, 27 Dec 2026: "remove the
  earlier and later button. add this bar reveal for the top too").
  - The top one says "From 7:00 AM" as it moves, and starts no earlier than midnight. The
    bottom one says "Until 10:00 PM", and goes no further than the next midnight.
  - Letting go saves the day's own hours. At least one time stays.
  - Nothing is drawn until one is pulled (Tyler, 28 Dec 2026: "when hover over remove these
    ui"). The pointer turns into an up and down arrow there, as on a card's edges.
  - A phone and the keyboard use Hours.
- **The code:** which hours a day has is `hoursOfTrip` in `src/lib/travel/day-times.ts`. A
  day's own are in `travel_trips.day_info`, saved by `setDayHours` in
  `src/server/travel/trips.ts`, which locks the trip's row, so two quick saves both hold.
  The view is `day-hours-view.tsx` and the pull `use-day-edges.ts`.

## Moving and changing times

Travel features 9, stage 4. Nothing here pops up when it works.

- **Drop a card on a time** and it starts then, on that day, with its length kept.
  The time under it is ringed, and the card in the hand says that time too.
  - The day keeps its lines still while a card is over it. The card stays faint
    where it was, and its own time is listed as free there.
  - Let go anywhere else on a day, a card keeps its own time, which is ringed when it
    is one of the free ones. One with no time goes beside the card it was let go
    next to, and a line shows where.
  - With the times hidden, the day a card is held over lists its times until the card
    leaves it or is let go.
  - The times its place is shut that weekday are faint. It can still be dropped
    there, and gets the usual warning.
- **Several ticked cards** dropped on a time line up one after another in the board's
  order. A card with no length takes an hour, and they go round what is already on.
  One that doesn't fit before midnight goes to the day with no time, and a message
  names it.
- **Pull down from a time** with the mouse, from 1:00 PM to 3:00 PM, and New activity
  opens with both filled in. It stops at the next activity. Sideways still moves the
  Board, and the first 4 pixels decide which. A finger only scrolls.
- **Set a time** in a card's right-click lists the day's free times. The first row is
  "Next free time, 3:00 PM", the next one after the card that its length fits in, and
  the last is No time.
- **Set length** is 30m to 8h, "Until 1:00 PM" up to the next activity, and Other,
  which is typed. A number on its own is hours up to 12 and minutes over that, so "4" is
  4 hours and "45" is 45 minutes (Tyler, 27 Dec 2026: "set lenght does not work more than
  2h"). The longest is 24 hours. New activity has the same list and reads it the same way.
- **"Overlaps by 30m"** shows with the times hidden only, under the earlier of the two,
  with up to three buttons. With the times listed the two cards sit side by side (see The times):
  - **Move to 2:30 PM** moves the later one to the next time it fits. A full day has
    no such button.
  - **End at 2:00 PM** ends the earlier one as the later one starts. It isn't there
    when that would leave under 15 minutes.
  - **The tick** says this overlap is fine and hides it. It comes back when either
    one's time or length changes, because what is saved is both times as they were.
    On a repeat it is for that day alone.
- **Lock time** keeps a card's start time where it is, and a small lock shows beside it.
  - Dropping it on a time, Swap times, the overlap buttons and Clear times leave it
    alone, and a drop says so. It can go to another day, at the same time.
  - Changing the time by hand, in its right-click or its right panel, still works.
  - A day's ⋮ has Lock times for every timed card on it, which reads Unlock times once
    they are all locked. A card added later isn't locked.
- **Swap times** is in "2 selected". Each card takes the other's start time and keeps its
  own day and length. It isn't there with a stay ticked, or with no time to swap.
- **Split in two** is on a card of an hour or more. With Lunch inside a 4 hour museum
  visit it makes one card before Lunch and one after it. With nothing inside it splits
  down the middle. Both have the name, place and type. The first keeps the notes, cost,
  photos, Done and the lock, so the cost isn't counted twice.
- **Duplicate** puts the copy on the next time after the card that it fits in. A full day
  keeps the card's own time.
- **Copy to days** has a tick box per day, then "Copy to 3 days". Each copy keeps the
  time. The trip's 500 activities are checked before any is made.
- **Double-click a card's name** to change it where it is. Enter saves, Escape puts the old
  name back, and an empty one isn't saved. A repeat's name changes on every day.
- **Clear times** in a day's ⋮ asks first and says how many. The cards keep their order,
  because each keeps the part of the day its time was in, so a 9:00 AM card reads Morning.
  Repeats keep their times.
- **The code:** where cards go is `src/lib/travel/move-times.ts`, tested on its own. The
  right-click is `card-menu.tsx`, the overlap line `overlap-line.tsx`, and the pull
  `use-board-press.ts`.

## New activity

"+ Add" → New activity, a day's "+", and New activity on a time's right-click open one form
(`src/components/travel/new-activity.tsx`).

- **A day's "+" on the Board opens a menu** (Tyler, 27 Dec 2026: "Clicking on the +
  should give me 3 options"). The one on Ideas has all but the description.
  - **New activity** is the form without its Google Maps link box. A link pasted into Name
    turns the form into that box, with the link in it.
  - **Your Places** is second (Travel features 11, part 11). The place picked goes on
    that day at the time [a place gets](places-on-a-trip.md#the-time-a-place-gets), or in Ideas.
  - **Google Maps link** is that box alone. The activity goes on that day at its next free
    time, and the link fills in the rest.
  - **Add a description** opens the day's description with the cursor in it. It reads Edit
    description once there is one.
  - The "+" on a List or Calendar day opens the same menu (Travel trips 4, part 22). Its
    description is written in a small dropdown there, and saves on every day that shares it. "+
    Add" and a time's right-click open the whole form, link box included.
- **A day's "+" starts on its next free time,** the first with room for an hour, and on
  today the first from now on in the trip's time zone. With none it is empty.
- **Start time** lists the day's times, the ones with something on marked "taken". It
  can be typed too: "9:15", "915am" and "21:30" all work, outside the day's hours as
  well. With no am or pm, "3:00" is the one inside the day's hours. The right panel,
  Paste a booking and Add to a trip have the same box (`start-time-field.tsx`).
- **Length** is from a list or typed as "1h 45m". Empty counts as an hour. Its first row
  is "Until 1:00 PM", up to the next activity, and follows the start time.
- **"Overlaps Lunch by 30m"** shows under the start time. Create activity still works.
  Paste a booking says it too, before anything is made.
- **A time in the name fills the boxes** (Travel features 9, part 38). "1pm-3pm Working
  on video editing" is 1:00 PM for 2h. The words used are listed under the name, and
  clicking one keeps it in the name. A time needs am or pm, a colon, or two times with
  a dash and one of those, so "Studio 54", "7-Eleven" and "24h gym" are names.
- **A repeat in the name** needs a time in the same line: "every day", "weekdays",
  "Mondays", "every 3 days". "Every Day Cafe" alone is a name.
- **Breakfast, Lunch, Gym and Work** under Repeat fill the form with a ready-made repeat.
  One outside the day's hours moves to the first free time.
- **"In your Places"** lists up to four saved places under Name, from two letters (Travel
  features 11, part 6). Picking one fills the form and keeps the day and time. Enter makes the
  activity with exactly the words typed.
- **"Save to Places"** is a tick, off each time. When only that save fails, the activity
  stays and an error says why.
- **Create and add another** keeps the form open and empty, on the same day, at the next
  free time after the one just made.
- The reading is `src/lib/travel/typed-times.ts`, and what is on each day is
  `src/lib/travel/day-plan.ts`. Both are tested on their own.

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
  - **The heading's "+"** shows on pointing and opens the Board's menu for that day, or for Ideas.
  - **Each row** is a little tighter: a Done circle that marks it done or not,
    a circle with a tick, green once done, with the name crossed out as on the Day and Calendar
    tabs (Tyler, 6 Nov 2026: "make the
    checkbox green color", then "just chanbge the color"). It changes at once
    like the board's tick, and the other rows' ticks stay usable while it saves,
    the name, then Time, Type and Cost. There is no Delete column: a row's
    right-click menu, the card's own, has Delete, as the Trips table's rows
    do. A press on the row opens it on the right.
  - **Every value changes in its cell** (Travel trips 4, part 9): the name from the cog after
    it, the start time from the day's times, the type from the list, and the cost. An empty
    one says None, and with no signal they only read. A repeat's row asks "Changes for" first,
    as its panel does: every day or this day on, and for the time also this day only or days
    he picks. The cells are in `activity-cells.tsx`.
  - **The type is the chip** it has in every table.
  - **The ⋮ after the headings** hides and moves the columns, kept per person in this browser
    under `travel-trip-list`, a name that never changes.
  - **The arrow keys** go up and down the rows, and Enter opens the one they are on.
  - **Free time is a grey row between activities,** "10:30 AM to 1:00 PM free"
    (Travel features 9, part 136). A click opens New activity at its start, and a
    row dragged onto it starts then, from another day too (part 137). Show times and Hide
    times in the ⋮ turn these rows on and off with the Board's. They aren't there while
    the List is sorted by a column, or while a search or filter is on, when a row that is hidden would look
    like free time.
  - **A day's repeats are one row,** "3 repeats", closed at first (part 138). A click
    lists them under it. One repeat alone shows as itself. A search or a filter
    that finds one opens the row.
  - **Type and Time change from their cells.** Type opens your types. Time opens the
    day's times, the ones with something on marked "taken", and the row goes to its new
    place in the day. A repeat's time changes in its right panel.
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
  - The name takes whatever width the other columns leave, 176px at least, and cuts a long name
    short. At 1440 wide a row never runs past the panel, with Mass select on too. In a narrow
    panel, as on a phone, the table scrolls sideways with every heading over its column.
- **Calendar:** the trip's dates as weeks, Monday first, each day listing its activities by
  time. A trip with no start date says so, with a date picker that saves one.
  The weekday names stay at the top while the weeks scroll under them, and the
  first square of each week names its month, such as "19 Jan".
  Today has the green Today chip. Pointing at a day of the trip shows a "+" at the right of its
  number, which opens the same menu as on the Board. It shows on keyboard focus too, and always
  where there is no mouse. Days outside the trip have none, and with no signal
  no day has.
  A card drags onto another day of the trip (Tyler, 4 Nov 2026: "Keep time
  and part"), keeping its start time and part of the day, through
  the board's own move. A drag starts after 8px, so a click still opens the
  card. Only a mouse drags, so a finger always scrolls. Dates outside the trip
  take no drop. The week is never narrower than 720px: in a narrow panel, as
  on a phone, it scrolls sideways and each card's name sits on its own line
  under its time.
  The days' descriptions have a line of their own under the dates (Travel features 9, part
  106): a grey bar over the days that share one, and plain words on a day with its own.
  One line is all they take, so a long one is cut, and pointing at it shows all of it. A
  week with no description has no such line.
  Each date says how much of its hours is free, "5h free" (Travel features 9, part 139). A full
  day says nothing, and a narrow panel, as on a phone, leaves it out.
- **What a filter hides.** With a search or Filter on, Board, List and Calendar say "2 hidden by
  the filter" on each day it applies to, whether the day still shows other cards or none. Day, Map
  and Photos say it on one line under the header, with a Show button that clears the search and
  the Filter (Travel trips 4, part 15). When nothing at all matches, the header's own line says so
  instead. A search waits 300ms after the last letter.
- **Day** (Travel features 6, part 9): one day with its hours down the side.
  - It shows the day's own hours ([The hours of a day](#the-hours-of-a-day)), and as
    many more as an activity outside them needs. A flight at 6:00 AM starts an 8:00 AM day
    at 6:00 AM. It showed all 24 hours until 27 Dec 2026.
  - The day is picked from a list you can type into, or with the arrows either side of it. At the
    first and last day that arrow goes away and its room stays, so nothing moves. The day stays
    picked while you look at another tab. An activity clicked open after
    that takes its place: the tab opens on that activity's day. With neither, it
    opens on today during the trip, otherwise on Day 1, and so it does after an
    idea is clicked. While the tab shows, only its own list and arrows change the
    day, so deleting or moving the open activity never does. It opens scrolled to
    the day's first timed card, or to its first hour.
  - A card with a start time is a block as tall as its length, or an hour when
    it has none. Cards that overlap sit side by side. One that runs past
    midnight stops there, unless the day's hours run past it too.
  - Dragging a block changes its start. Dragging its bottom edge changes its
    length. Both move in 15-minute steps inside the hours shown, and the block shows its new times as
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
  (Tyler, 3 Nov 2026: "Straight lines", free, showing the order only), with the Day tab's list of
  days and arrows, which hold Every day and Ideas too.
  A right-click on a row of the list under the map opens the activity's menu. With one day picked,
  a pin says its start time instead, "9:00" (Travel features 9, part
  140). One with no time keeps its number. Where two would cover each other the later
  one stands higher, worked out again at each zoom, and the lowest is in front
  (`src/lib/travel/map-pins.ts`). Its last row is Ideas, which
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
  every picture in the notes, as the picture cards Places uses, with a heading per day and how
  many photos it holds, then Ideas, then "Trip notes" for the pictures in the
  trip's description and notes. Days with no photo are left out. A card's
  photo, or a picture in a card's notes, opens that card. A picture in the
  trip's description or a trip note opens it in the left panel. It follows
  the search and Filter, like the other tabs. Unsplash photos load small; an
  uploaded photo loads as it is. A trip with none says "No photos on this trip yet." The arrow
  keys move between photos and Enter opens one. A right-click on an activity's photo opens the
  activity's menu, and a trip note's photo has none.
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
  are in it, on the Board Fold all days and Hide times, on the Board and the List Hide past days, and on every tab of a trip with dates, Date first. It took the place of the More dropdown (Tyler, 3 Nov 2026:
  "Replace the "More" dropdown with a 3 vertical dot") and sat after the tabs
  until 6 Nov 2026. The header reads: the back arrow, the tabs, "N selected", the search
  box, Select, the Ideas bulb, Jump to a day with the arrows for a week either side
  of it on the Board, Filter, Views, "+ Add", then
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
- **Google Maps link** takes up to 20 links at once (see [Activities](activities.md)).
- **Your Places** opens All places, the list of the trip's places and the saved ones
  ([Places on a trip](places-on-a-trip.md)), as the bookmark on the Ideas column does.
- **Plan with AI** folds open to Draft a plan, Fill every gap and Suggest Ideas (Travel trips 4,
  part 15; see [Drafting a plan with AI](drafting-a-plan.md)).
- **Paste a booking** reads a confirmation email ([Booking emails](booking-emails.md)).
- **Add to phone calendar** has the link a phone subscribes to ([Phone
  calendar](phone-calendar.md)).
- Each opens as a dropdown from the button, where a window was until 1 Jan 2027.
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
hidden. A note put back opens in the left panel. The Bin stays open, as a dropdown from the ⋮.
With two
rows or more, "Put all back"
at the left of its foot returns every activity and note in one go,
by the same rules, and opens none of them. It is all of them or none: past
the trip's 500 activities or 200 notes nothing moves and an error says why
(`restoreAllFromBin` in `src/server/travel/trip-admin.ts`). A row's grey line starts with the day
it goes, as in the other Bins: "Goes for good 29 Jan · Day 2 · deleted yesterday". Delete for good
asks on the row itself
("Delete for good" and Cancel), since it can't be undone, and spins until the
row goes. A delete that fails says why and brings Put back again. It
empties one now (6 Nov 2026; before then it didn't ask). The count after Bin
in the ⋮ holds both.

## On a phone

Under 640px wide the board shows one day at a time, with two arrows either side of
the day's name, one for a day and a double one for a week, and a sideways swipe of 60px or more to move a day. A finger that
goes as far up or down as sideways is scrolling, so the day stays, and so it does
with two fingers or on a page zoomed in (`src/lib/travel/swipe.ts`). The name
carries its date, "Day 3 · Tue 19 Jan", and "· Today" on today. Opening a card switches to the Activity pill.
Moving a card to another day is press and hold, then Move to day. Moving a whole
day is Move day to in its ⋮.
Press and hold opens the same menu a right-click does on a card, on every tab
that has one, on a row of the List and on a trip note (the shell's `lib/hooks/use-long-press.ts`), because an iPhone sends no
right-click. A phone never folds days, so Fold all days isn't there, in the ⋮ or at the bottom right.
Where the middle header is too narrow for Board, List, Calendar, Day, Map and
Photos, as on a phone, they are one dropdown naming the view showing.

## Where it lives

`src/components/travel/day-board.tsx` and its smaller pieces in `day-board-parts.tsx`, `day-column.tsx`,
`board-card.tsx`, `board-actions.tsx` and `schedule-panel.tsx`. A day's ⋮ is `day-menu.tsx`, the number box
`add-days.tsx`, and days that are ticked `use-selected-days.tsx`. Descriptions are `day-description.tsx`
and `use-shared-descriptions.tsx`, the headings of a day's parts `day-parts.tsx`, and the
lists of days `day-finder.tsx` and `jump-to-day.tsx`. The order and gap rules are
`src/lib/travel/board.ts`. Day changes are `src/server/travel/days.ts`.
Suggest something is `suggest-time.tsx`. Fill this day's gaps are `src/lib/travel/fill-day.ts` and its AI call
`fillTripDay` in `src/server/travel/trip-draft.ts`; the rainy-day swap is
`src/lib/travel/rainy-day.ts`; typical weather and holidays are
`src/server/travel/trip-outlook.ts`; the filters are
`src/lib/travel/trip-search.ts` and `trip-views.ts`.
