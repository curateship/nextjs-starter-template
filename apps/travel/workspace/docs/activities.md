# Activities

The right panel shows the open activity. It has no close button: the first
activity opens on arrival, and another opens when its card is clicked.

## The panel: details, then notes

The header holds the type's icon, the activity's name written in place, and
the ⋮. Under it, top to bottom: the Been here line, the details one per line
(see "The details" below), the row of photos, then the notes. The details moved there
out of the ⋮ on 20 Dec 2026 (task "Misc 3": "Move all these out of the 2 dot
dropdown into the right panel"; Tyler picked "Above the notes"), then took
the shape Tyler drew the same day ("revamp ui"). Before, the notes were all
the panel showed (Tyler, 2 Nov 2026: "The only thing I want to see is the
tiptap editor like in project task").

- **The name** in the header is its own field (Tyler, 20 Dec 2026: "make the
  header title editable", after a large copy under the header went). Click it
  and type; Enter or clicking away saves, Escape puts it back, and an emptied
  name goes back to the saved one. It is as wide as its words, ends in "…"
  when the panel is too narrow, and never runs under the ⋮. Pointed at or
  typed in, it turns grey, with the keyboard ring drawn inside it so the
  header never cuts it off. With no signal it can't be typed in. The code is
  `ActivityTitle` in `src/components/travel/activity-details.tsx`.

**Work has a shorter panel** (Travel features 9, part 147). Place, Rating and Must do
are left out, and "Show more" brings them back for that activity until the page is
loaded again. A line with something in it always shows, and one that is emptied stays until the
activity is opened again. A repeat of type Work does the same. The rule is
`src/components/travel/use-shorter-panel.ts`.

The notes are always open to write in, in the shell's editor. Clicking a card open puts the
blinking cursor in them, under "Write something", with no toolbar showing
until words are selected (task "Misc"; Tyler, 3 Nov 2026: "clicking on task
should not show the toolbar"). The activity opened by itself on arrival
leaves the cursor alone. The activity's picture
lies faintly behind the top of the panel, as the trip's cover does on the
left. Selecting words shows a toolbar over
them: bold, italic, headings, lists and link. Notes save 700ms after the last
letter, when the editor is left, and when another activity opens.

**A save that fails is tried again.** The red message says why, and Travel holds
the words until they are in: it sends them when the signal returns, when the
note is left, and with the next letter typed. Closing the note keeps them, and
opening it again shows them over the older saved ones. Only the newest words
are held. They are dropped once their activity, note, saved place or trip is
deleted, a day removed with its activities included. A reload before they are in
still loses them. The same goes for the trip's description, its notes, a saved
place's notes and the Trips dashboard's page (`src/lib/travel/held-notes.ts`).

Held words belong to whoever wrote them. When somebody else signs in on the same
tab they are dropped, so they never show in that person's account or are saved
there. For the same reason they are only sent while a trip or the Trips dashboard
is open: away from both they wait, and go as one is opened again.

**Words changed on another device** show in an open note once the trip is read
again ([Trips and the trip page](trips-and-the-trip-page.md)), unless something
typed here is still to be saved. That stays and is saved over them.

Notes are kept as the editor's own document (JSON), the way Project keeps a
task's notes, and cleaned on the server to what the shell's written pages
allow plus Travel's "/" blocks (`src/lib/travel/notes.ts`). Typing "/" in the
notes adds an Image, Place, Video or Map block: see
[Notes and the "/" blocks](notes-and-blocks.md). Anything that isn't such a
document is saved as no notes.

## More photos on a card

Tyler, 5 Nov 2026: "Row of small photos". A card holds up to 30 photos.

- **The row** sits under the details, above the notes, and always shows: a
  card with no photos has a lone "+" (task "Misc 3": "The thumbnail and the +
  square act as a place to click to add image"). It is where the card's
  picture is set, so the details have no Picture line. Picking a place can
  fill it too. With no signal, a card with no photos shows no row.
- **The first photo is the card's picture,** the one on the board and behind
  the panel. The first one added becomes it, and dragging another photo to
  the front makes that one the card's picture. A dropped photo stays where it
  was let go while it saves, and goes back if the save is refused. The card's
  picture has no ring of its own
  (Tyler, 20 Dec 2026: "remove the black border"); pointing at it says it is
  the card's picture. The keyboard's ring is drawn inside a photo, so the
  panel never cuts it off.
- **"+" at the end** opens the media library straight away, to upload a photo
  or pick one already there (Tyler, 6 Nov 2026: "this didnt need to open a
  dropdown. Just open it straight to the media picker"). With Unsplash set up,
  an Unsplash button sits beside it. Each one is checked like the picture: one
  the person uploaded, or Unsplash's with its credit. Search with an empty box in
  the Unsplash window says "Type a few words to search for." At 30 photos both
  stay, and a click says "An activity can have at most 30 photos. Remove one to
  add another."
- **Clicking a photo** shows it large, with its credit, the arrows to the next
  and the one before, and Remove. The left and right arrow keys do the same as
  the arrows, and so does a sideways swipe on a phone, left for the next. Any photo but the first has "Use as the card's picture", which moves
  it to the front as a drag does, for a phone or a keyboard. Remove asks first, in the window's own foot:
  "Remove this photo?" with Remove and Cancel. Cancel, Escape or moving to
  another photo drops the question. Removing takes it off the card; the file
  stays in the media library.
- **A photo whose address no longer loads** never shows the browser's
  broken-picture icon (`cover-image.tsx`). A board card leaves the picture out.
  The row, the Photos tab, the Trips dashboard's right panel, Rate the trip and
  a note's Place block show the activity type's icon instead.
- **Duplicate, Copy day and Copy trip** keep the photos with each copy. A card
  in the bin keeps its photos for when it comes back.
- **With no signal** the photos show and open, but can't be added, moved or
  removed.

The photos after the first are the `travel_activity_photos` table
(`drizzle/0104_travel_activity_photos.sql`); the whole row is saved at once by
`setActivityPhotos` in `src/server/travel/activity-photos.ts`.

## Been here before

Tyler, 5 Nov 2026: "Card mark + panel line". When a card's place was marked
Done on another of the person's trips:

- **The board card** gets a small clock-with-an-arrow mark after its name.
- **The right panel** says, above the notes, "Been here: Kyoto, March 2026, you
  gave it 2 of 5". The trip's name opens that card on that trip. With no
  dates on that trip the month is left out, and with no rating the rating is.
  More visits add "and 2 more times", and the line names the latest: by date,
  or, on trips with no dates, by when the card last changed.
- **Only cards with a place count, on both sides,** so two cards both called
  "Lunch" never match. Two places match when Google's place is the same, or,
  when either has no Google place, when the place names match
  (`samePlace` in `src/lib/travel/same-place.ts`). Two different cafes with
  the same name and no Google place do look like the same one.
- **Left out:** this trip's own cards, cards not Done, and trips and cards in a
  bin.

The matching is `listBeenHere` in `src/server/travel/been-here.ts`, loaded with
the trip page.

## The details

The activity's details sit in the right panel, above the notes, one per
line, as Tyler drew them on 20 Dec 2026 (task "Misc 3": "revamp ui", then
"condense the rows a tiny bit"). From 6 Nov 2026 to 20 Dec 2026 they were
grouped grey rows inside the ⋮. The code is
`src/components/travel/activity-details.tsx`, and the line's look is
`look="property"` in `src/components/travel/pick-rows.tsx`.

- **Each line** is an icon and the name in grey, then the value, with no box,
  divider or arrow. Lines are 32px tall (Tyler, 27 Dec 2026: "reduce the
  spacing between the row a bit") and turn grey while pointed at or open. An
  empty value reads "None" in grey. Where the lines are narrower than 18rem the
  value sits under its name and every line is 44px; from 18rem the name takes a
  7rem column and the value sits beside it.
- **Every line is the same height** (Tyler, 28 Dec 2026: "the spacing between
  items all must be equal"). A value keeps to one line and ends in "…" where it
  doesn't fit, and pointing at it then shows it whole
  (`src/components/travel/one-line.tsx`).
- **The space over the first line** is the 7px it has at the sides (Tyler, 28 Dec
  2026: "should be the same padding as the sides"), with or without a picture
  behind the header (`linesTop` in `src/lib/travel/panel-gutter.ts`).
- **One press picks.** A line with choices drops them from the line, the
  current one ticked, and a pick saves and closes. A long list, such as Day
  on a 30-day trip, opens scrolled to the ticked row (see
  [The trip's left panel](the-trip-panel.md), Trip settings). The list is only as wide
  as its longest choice, at least 10rem, and starts at the line's left edge,
  not the line's whole width (Tyler, 20 Dec 2026: "reduce the width"). A typed value opens a
  small box with its fields. Escape closes that box.
- Every field saves itself. There is no Save button.
- **With no signal** the lines still show what they hold, and nothing opens but
  Place. It opens to read when anything is saved about the place: the address,
  Google's rating, the opening hours, and the website, menu and phone as links,
  with Open in Google Maps. Nothing in it changes anything.

The lines, in order:

- **Type:** a chip of the type's name in a light wash of its colour, such as
  a blue "Flight". It drops the person's types, each with its icon, and No
  type.
- **Must do:** a tick box alone, ticked for Must do (see "Must do" below),
  drawn in black rather than the site's main colour (Tyler, 20 Dec 2026: "the
  must do checkbox should be black").
  It has no Yes or No beside it (Tyler, 20 Dec 2026: "the "must do"
  checkmark makes no sense. Its a no when unchecked. and yes when checked").
  Clicking anywhere on the line ticks it. It changes on the click and takes no
  second one until the first has saved, so ticking fast can't leave it wrong. A
  refused save puts it back. Its icon is the
  flag the card uses, not the star in Tyler's drawing, so it isn't read as a
  rating. Its box is as tall as the words on the other lines, and goes under
  its name where theirs do (Tyler, 28 Dec 2026: "the checkbox is pussing the
  items out").
- **Day:** Ideas, or the day and its date, such as "Day 3 · Tue 29 Dec". Today
  reads "Day 2" and the green Today chip in place of its date, as on the Board.
- **Time:** "8:10 AM · 3h", the start, then the length and the nights for a
  stay in grey. It opens the start time, the length in hours and minutes, and nights for a stay, up to
  365. With a start and a length, a grey line under them reads "Ends 11:30 AM",
  or "Ends 1:15 AM the next day" past midnight. Nights shows for a Hotel or anything with nights set. Clear, beside a
  start time that is set, takes it off and saves at once. New activity and
  Paste a booking have the same Clear.
- **Part of day,** on a card on a day with no start time: Any time, Morning,
  Afternoon, Evening or Night (see [The day board](the-day-board.md)).
- **Weather,** on a card on a dated day, read only (Tyler, 4 Nov 2026: "put
  it in the 3 dot dropdown right panel"): the high and low, then in grey the
  forecast's chance of rain, such as "18° / 9° · 70% rain", or, past the
  forecast, "9° / 0° · rain 5 of 30 days" for what the day is usually like.
  For an outdoor card with a start time the chance of rain at its hour
  follows, such as "40% rain at 2:30 PM" (Tyler, 6 Nov 2026: "Card + panel";
  see The day board). The icon is the forecast's kind of weather. The weather
  is loaded once per trip page and shared by both panels (`useTripWeather`,
  `src/components/travel/day-weather.tsx`; the words are `weatherRow` in
  `src/lib/travel/weather.ts`).
- **Holiday,** when the day is a public holiday in the country you are in that
  day, read only ([Outside services](outside-services.md)).
- **Place:** the place's name, underlined. It opens a Google Maps link first (see below), then a search for the
  address. With Google on, picking a suggestion
  saves the place and fills its opening hours, website and phone. A spinner turns
  in the box while Google is asked, and "No places found" shows when it has no
  match. Escape puts back the saved place and leaves the window or dropdown
  behind it open, so a stray letter can't replace a Google place with typed
  words. The next Escape closes what is behind. A typed place still saves when
  the box is left, and keeps the hours, website and phone that were there. The
  week of opening hours has the activity's own weekday in bold, once the trip has
  dates. "Open in Google Maps" opens it in a new tab.
  Opening hours can be typed by hand (see "Opening hours" below). A start
  time outside the hours warns, such as "Closed at 6:00 PM on Tuesdays". A
  day the place is shut all day warns with or without a start time, "Closed
  on Mondays", with a "Move to Day 2 · Tue 3 Nov" button for the nearest
  day it's open, the same move as on the card. With no start date the
  weekday isn't known, so it doesn't warn. Website and
  Menu open in a new tab, and Phone has a Call button.
- **Cost,** in the trip's currency, added up in the trip's Budget block.
- **Rating:** once the activity is done or its day is over, 1 to 5 stars,
  "Would go again", and Save to saved places. The stars and Would go again
  change on the click and go back if the save is refused
  (`use-shown-value.ts`).

Inside a row's box the row's own name is the field's label, so a field on
its own carries no second label on screen; screen readers still read one
(Tyler, 4 Nov 2026: "Remove all these duplicate labels"). The Cost field says
its money in its placeholder, such as "0 CAD". A box with several fields,
such as Time, keeps a label on each.

**Cost and the length refuse what they can't read** (Travel polish 2, 18 Dec
2026), and so does the trip's Budget. An error says why and the saved value
comes back, where other fields keep what was typed.

- **Cost and Budget** take a plain amount, with or without its currency:
  "12.50", "1,200", "1200 JPY", "$12.50". A minus sign, a word, or a comma used
  as the decimal point ("12,50") is refused. An empty box clears the amount.
  Before, "-50" saved 50 and "abc" wiped it. The rule is `parseMoney` in
  `src/lib/travel/rules.ts`.
- **The length** takes whole hours and whole minutes. Before, "1.5" hours saved
  15. A length the server refuses, such as 3 minutes, goes back too.

Trip settings uses the same `pick-rows.tsx` in its own grey grouped look
(`look="list"`, the default), and stays a tabbed ⋮ (`TabbedMenu`) in the
left panel.

## The ⋮ menu

The ⋮ in the panel's header holds the activity's actions alone, as wide as
its longest row: Add tips (see "Tips by AI" below), Duplicate activity and
Save to saved places, which reads "Saved" once the place is there, then Delete
activity in red under a line of its own (task "Misc 3": "Add
delete actvitiy button here"). Delete moves the card to the trip's bin, where
Put back returns it, so it doesn't ask first.

- **Why Delete went missing:** while the details were in the ⋮, the menu was
  taller than most screens and Delete sat below its scroll, out of sight.
- **Its look:** the shell's `src/components/shared/folding-menu.tsx`, the
  same as "+ Add", the ⋮ at the end of the schedule's header and each day's
  ⋮ (Tyler, 3 Nov 2026: "every time you created a dropdown, you made
  something different so all of the dropdown has slightly different ui").

## The footer: Done

The open activity's state is pinned to the bottom of the panel, with a line
above it, as Project's task footer is (the Admin 3 panel design, 6 Nov 2026).
It reads "Not done yet" with Mark done, or "Done" with Mark not done. Done is
the only state an activity has, since bookings went on 2 Nov 2026. It changes
on the click, takes no second click until the save is in, and goes back if the
save is refused. With no
signal there is no footer, since nothing could be saved.

## Opening hours

Google fills them in with a place. Add or Edit under Opening hours types them
by hand, one row per weekday.

- **Each day is one of three things:** open, with a line for each time it
  opens (up to four, so lunch and dinner are two lines), Closed, or Not set.
- **A day nobody set is Not set, never Closed.** It doesn't warn, "Move to"
  never offers it, and the panel's list leaves it out. Setting Monday alone
  saves Monday alone.
- **Opening Add and leaving saves nothing.** A change saves when its field is
  left, and changing one line keeps the day's others.
- **A time left empty** goes back to the last one saved, and the error says
  "Type both times, or untick the day if it's closed." Nothing is sent.
- **Copy to every day,** under an open day's times, gives the other six days
  the same hours, second openings included, in one save. It replaces whatever
  hours they had.
- **A second opening,** such as lunch and dinner: "Add hours" under an open
  day's times adds one an hour after the last closing, up to four a day, and
  Remove beside it takes it away.
- **The stored week** is seven entries from Sunday: a list of times, an empty
  list for closed, or null for not set (`openingHoursSchema` in
  `src/lib/travel/rules.ts`). Before 18 Dec 2026, Add filled in 9 to 5 for all
  seven days and saved the lot, so a card typed by hand back then can still show
  9 to 5 on days nobody typed. Clear hours empties them.

## A Google Maps link fills it in

Task "Misc": "Add ability to add a google map link and the app fills all the
fields automatically including the cover"; Tyler then picked "On an activity".

- **Where:** the Google Maps link field in New activity, where the name may
  then be left empty, Google Maps link in a Board day's "+", which is that
  field alone, and at the top of the details' Place row with Fill. A link
  pasted into New activity's Name moves to the link field by itself.
- **A saved place fills the same way,** from New place on the Trips dashboard
  and from the Google Maps link box on a saved place already made (Travel
  features 7). It takes everything but the opening hours, which a saved place
  doesn't keep. See "Editing a saved place" below and
  [The Trips dashboard](trips-dashboard.md).
- **What you typed wins.** In New activity, a name you typed and a type you
  picked stay, and the link fills everything else. Fill, on an activity already
  made, still changes both to the link's.
- **While it reads,** New activity says "Reading the Maps link. This takes a few
  seconds." and keeps everything typed.
- **What it fills:** the name, the type (Google's kind of place matched to
  Flight, Hotel, Food, Sight, Transport or Other), the place and its position,
  opening hours, website, phone, and the place's first Google photo as the
  picture, saved into the person's media library.
- **Links it reads:** full Google Maps addresses and the short
  `maps.app.goo.gl` links from Share. Only Google's own addresses are ever
  fetched, one redirect at a time, so the server can't be sent anywhere else.
  At most 60 fills per person per 10 minutes.
- **Without a Google key, the app visits the link** (Tyler, 3 Nov 2026: "When
  i say step further I mean that the app takes another step to visit the
  google link and then capture the image"). The server opens the link in a
  hidden browser, waits for the venue's panel to draw, and reads its name,
  category (which picks the type: "Ramen restaurant" is Food), address,
  phone, website and main photo. The photo is downloaded from Google's photo
  host and saved into the person's media library. The page a server fetches
  without a browser holds none of this, because Google draws the panel in the
  browser (`src/server/travel/maps-browser.ts`).
  - A link that holds a place opens its panel straight away. A link with only
    a name and a pin is searched at the pin, and a search that lists several
    places opens the first. Each fill takes a few seconds, longer when it has
    to search.
  - Only Google's own addresses are opened in the hidden browser; fonts and
    map tiles aren't downloaded. One page at a time, and the browser closes
    after a minute with nothing to do. With four fills already waiting, a
    new one skips the browser and fills from the link alone, so one person
    pasting fast can't hold everyone up.
  - Opening hours aren't read from the panel; they come with the key.
  - When no panel shows, or the server has no browser, the link's own name,
    address and pin still fill in, with the map from its preview as the
    picture.
  - One error toast names what is missing, such as "Filled the name and place.
    Opening hours, website, phone and photo need a Google Maps key." With a name
    you typed it says "Filled the place." instead. It shows
    from New activity and from Fill in the Place row. With the key nothing pops up.
  - **The live site needs a browser:** locally the app uses the Chromium that
    Playwright installed, and a link fills the name, type, address and photo
    there. Two settings on Travel's website in Coolify give the live site one,
    with no change to the shared Dockerfile: `WEB_PACKAGES=chromium` as a
    build-time variable and `TRAVEL_CHROMIUM_PATH=/usr/bin/chromium` at run
    time. Both are on since 23 Dec 2026, and a link pasted on live fills the
    name, type and photo in about 12 to 17 seconds. Without the second, the
    live site fills from the link alone.
  - **What the live site can't get on its own** (checked 20 Dec 2026, after
    Tyler: "it doesnt capture the image"): the page Google sends a server
    with no browser holds no photo of the place, no phone and no website.
    Read that way, a live fill gets the name, address and pin, and at best
    the map preview, and never a type, which comes from the same panel. A place
    photo and a type on the live site need Chromium as above. Tyler chose that
    over a Google Maps key (22 Dec 2026).
- **With a Google key,** Google's place service fills everything including
  hours and its photo, and the hidden browser only opens when the service has
  no photo.
- **Cookie question:** in some countries a short link first goes to Google's
  cookie question; the real address inside it is read and checked like any
  other. The hidden browser is asked too, on the live server in Germany. It
  clicks the button that turns cookies down, told by the form's own field
  since its words are in the country's language, and it never reads that page
  as a place. Without that, a live link was named "Bevor Sie zu Google
  weitergehen" (23 Dec 2026). Every page is asked for in English, because the
  type is read from Google's English category.
- **The country is always in the address.** Google leaves it off for a place in
  the reader's own country, so a server in Canada got "Toronto, ON M5V 3L9" and
  Places' By country had nothing to fold it by. The page is asked for as if from
  Liechtenstein, so only places there lose their country (23 Dec 2026).
- **When it can't:** a link to something else says it isn't a Google Maps
  link; a link with no place in it says to copy the place's own link. From
  New activity the activity is still made, on the day picked with the name
  typed, and opens to be filled by hand; the error toast says why.
- **The code:** `readMapsLink` in `src/server/travel/maps-link.ts` reads a link,
  `fillFromMapsLink` writes it on a card and `saved-place-link.ts` on a saved
  place. The hidden browser is `maps-browser.ts`.

## Pasting several Maps links

"+ Add" → Paste Maps links takes up to 20 Google Maps links in one go
(Tyler, 3 Nov 2026: "Ideas, wait for photos").

- **What it takes:** links one per line, or anywhere in other text, such as
  a list a friend sent. Only Google Maps addresses are picked out, each once,
  and a full stop or bracket after one isn't part of it. The window says how
  many it found as the text is pasted.
- **Where they go:** every card lands at the end of the trip's Ideas.
- **One at a time:** each link is filled the way the Google Maps link field
  fills one, photo included, then the next. The board reloads as each lands,
  and the window lists each by name, with "no photo" when none was found.
  Each takes a few seconds, so 15 links take about a minute. One at a time
  keeps the hidden browser's waiting line under its 4, so every card gets
  its photo and nobody else waits behind a long paste.
- **A link it can't read** makes no card. It is listed with why, such as
  "Google couldn't find a place from that link", and the rest carry on.
- **A place already on the trip** makes no card either. It is listed as
  "Skipped: Kinkaku-ji is already on Day 2." in grey, not as a failure (see
  "A place already on the trip" below).
- **Stopping:** "Stop after this one" ends the paste after the link being
  read, and closing the window does the same. The button turns to "Stopping after
  this one" with a spinner until that link is done. What was made stays.
- **Opening one:** a place that was added is a link in the list. Clicking it
  closes the window and opens the activity on the right.
- **Links left over:** after a stop, the limit or a failure, "Put 3 links back"
  beside Done puts the ones that failed or were never tried back in the box,
  ready for Add places. The ones that made a card, or were already on the trip,
  stay out. With none left over, Done is alone.
- **Hidden Ideas:** the first card made brings the Ideas column back if it was
  hidden, as Suggest Ideas does, so the new cards are in view.
- **The limit:** each link counts as one of the 60 fills a person has in 10
  minutes. At the limit the paste stops and says to wait a few minutes.
- **The live site** has no hidden browser yet (see below), so there each
  card fills from its link alone, with no photo or type, until Chromium is added.
- **The code:** `src/components/travel/paste-links-dialog.tsx`,
  `addActivityFromMapsLink` in `src/server/travel/maps-link.ts`, and the link
  check, shared with the server, in `src/lib/travel/maps-links.ts`.

## No bookings

Tyler removed the booking feature on 2 Nov 2026. An activity has no Booked or
To book mark, confirmation number, booking link or files of its own; only the
cost stayed. The columns went in
`drizzle/0099_travel_remove_booking_and_journal.sql`. The trip's own documents
went too, on 2 Nov 2026 (see [The trip's left panel](the-trip-panel.md)).

## Google's rating, reviews and price

Tyler, 4 Nov 2026: "Rating, reviews, price", and "New fills only".

- **What shows:** a card whose place came from Google reads "Google 4.6
  (2,300) · $$" in grey, after its cost and the person's own stars. The words
  "Google" keep it from reading as the person's own rating. The Place section
  of the details shows the same line under the address. Compact cards leave it
  off.
- **The price** is Google's own scale of one to four $, whatever the trip's
  money, or Free.
- **Which cards:** only places picked from the search, filled from a Maps
  link, or found for a drafted plan since 4 Nov 2026. Older cards show
  nothing until their place is picked again. Without a Google key, a Maps
  link fills no rating.
- **Where it is kept:** inside the card's place, with Google's kinds of place
  (used for the rainy-day swap on [The day board](the-day-board.md)). So it
  travels with Copy trip, Copy day, Duplicate and saved places.
- **The code:** `placeExtras` in `src/server/travel/google.ts`, and the line
  in `src/lib/travel/google-rating.ts`.

## New activity

"+ Add" and each day's + open it, set to the day it was opened from. Closed
half filled and opened again, it keeps the name typed and nothing else, so one
day's time or Maps link never lands on another day's activity. An idea can have
a start time too (Travel features 9, part 64).
Day and Start time have a line each, because side by side a date such as
"Day 2 · Sat 19 Dec" ran into the time (Tyler, 19 Dec 2026).

## The picture of a picked place

Tyler, 4 Nov 2026: "Only fill if empty".

- **What happens:** picking a place from the search in the Place section
  fills the card's picture with that place's first Google photo, the way a
  Maps link does. It lands a moment after the place, saved into the person's
  media library.
- **New place and Paste a booking do the same** for a place picked in them, once
  the saved place or the activity is made ([The Trips
  dashboard](trips-dashboard.md), [Paste a booking](booking-emails.md)).
- **A saved place does the same** when its place is changed while editing it
  (Tyler, 26 Dec 2026: "fix both").
- **A second place picked** before the first one's photo has come: the first
  photo is dropped, on an activity and on a saved place.
- **Only when empty:** a card that already has a picture, uploaded or from
  Unsplash, keeps it. A picture set while the photo downloads wins too.
- **Drafted plans:** each place Google finds for Draft a plan or Fill this day
  gets its photo the same way.
- **Safety:** the photo must belong to the place saved on the card, so the
  server can't be made to fetch anything else, and only Google's photo host
  is ever downloaded from. At most 120 a person per 10 minutes.
- **Without a Google key,** nothing changes.
- **The code:** `fillPickedPlacePhoto` and `fillSavedPlacePhoto` in `src/server/travel/place-photo.ts`,
  which also holds the photo code Maps links use.

## A place already on the trip

Tyler, 4 Nov 2026: "Skip it, say where". Adding a place the trip already has
is skipped, with a message such as "Kinkaku-ji is already on Day 2.", or
"Kinkaku-ji is already in Ideas." for one not on a day yet. Paste Maps links
lists either under Skipped, on any day up to the trip's 365th
(`ALREADY_ON_TRIP` in `src/lib/travel/errors.ts`).

- **Two places are the same** when Google's id for them is the same. When
  either has no Google id, the names are compared, ignoring case and spaces:
  a card's place name, or its own name when it has no place.
- **Where it is checked:** Paste Maps links, a Maps link in New activity or
  in the Place section, picking a place from the search, Add from saved
  places, and Go again's Add to trip.
- **What doesn't count:** cards in the trip's bin, and the card being filled
  itself. A place typed by hand in the Place section is the person's own
  words, so it is never refused. Duplicate, Copy day and Copy trip copy on
  purpose and aren't checked.
- **A place typed by hand** that matches another card is saved, and the
  Place section shows the same line under the address, such as "The Vintage
  Cafe is already on Day 1.", as a warning only.
- **Known gap:** two different places with the same typed name, such as two
  "Starbucks", count as one when neither came from Google.
- **The code:** `src/lib/travel/same-place.ts`, and `refuseSamePlace` in
  `src/server/travel/trips.ts`.

## Must do

Tyler, 4 Nov 2026: "Filter: Must do only", "AI plans around it", "Warn if
left in Ideas".

- **Setting it:** the Must do tick box in the card's details, or Mark must
  do on a card's right-click, which reads "Mark not must do" on one that has
  it.
- **On the card:** a filled flag after the name, never a star, so it can't be
  taken for a rating. Compact cards show it too.
- **Filter** has Must do, and a saved view keeps it.
- **AI:** Draft a plan and Fill this day are told every place already on the
  trip, Must do ones first, and never to plan them again. Fill this day is
  told which of the day's cards are Must do, and keeps them. Neither ever
  moves or changes a card.
- **Left in Ideas:** once a dated trip has started, a Must do card still in
  Ideas reads "Must do, not on a day yet" in red. A trip with no start date
  never warns.
- **Copies** keep it: Copy trip, Copy day and Duplicate.
- **Where it is kept:** `must_do` on `travel_activities`, migration
  `drizzle/0103_travel_must_do.sql`.

## Tips by AI

Tyler, 4 Nov 2026: "Into the card's notes".

- **Where:** Add tips, first in the card's ⋮ menu, before Duplicate.
  The menu stays open with "Writing tips…" while the AI answers.
- **What it writes:** three to five short tips, such as the best time to go,
  what to order, tickets or how long to allow, added after whatever the notes
  hold, under a "Tips" heading, as a list. The notes then show them, to change
  like anything else written there.
- **It never rewrites:** pressing it again adds a second Tips list.
- **What the AI is told:** the place's name and address, its type and the
  trip's destination, and never to invent prices, hours or phone numbers.
- **Limits:** the person's monthly AI allowance, and at most 30 a person per
  10 minutes. With no AI key it says AI isn't set up. An answer with fewer
  than three tips saves nothing and says to try again. Tips that would take
  the notes past 100,000 characters, the most a save takes, add nothing and
  say to shorten the notes.
- **The code:** `src/server/travel/place-tips.ts`.

## Saved places

Save to saved places copies the name, type, place, links, notes and picture.
The button then reads "Saved" with a tick, for as long as the place is in
Saved places and not in its Bin. A place already there is never added twice:
it is the same place when Google's id matches, or the name when either has no
id (`findSamePlace`), so a second card at that place reads "Saved" too.
Any card can be saved, done or not, an Idea too (Travel features 6, part 8):
from Rating in the card's details, from a card's right-click menu on the Board and
the List, or for every ticked card at once from "N selected". Saving several
skips the ones already there.
The copy is its own from then on, so editing a copy on a trip never changes
the saved place, and editing the saved place never changes a copy.

- **Away from a trip,** saved places live in the Trips dashboard's Places
  section, with Go again and Been beside them ([The Trips dashboard](trips-dashboard.md)).
  New place, Add to a trip on any day, editing and the Bin are there.
- **Inside a trip,** "+ Add" → Saved places opens a window with two tabs,
  Saved and Go again (Tyler, 4 Nov 2026: "Tab in Saved places", "Ticked
  only"). Each place has Add to trip, which copies it into the trip's Ideas
  with no cost, rating or Done. The button then reads "Added" with a tick until
  the window closes, so a second press adds nothing. Opening the window again
  offers Add to trip again, except on a place still on the trip. A place the trip
  already has reads "On Day 2" or "In Ideas" in place of the button, on both
  tabs, by the same check that refuses a second copy (`findSamePlace`). Its bin,
  which says on hover "Delete. Waits 30 days in the Bin under Places.", moves a saved place to Places' Bin. The
  bookmark on the Ideas column opens the same window.
- **With nothing saved, the window says how:** "No saved places yet. Right-click
  an activity, or open its ⋮, and pick Save to saved places."
- **The window's search box,** above the tabs, narrows both lists by name,
  address or country as you type. "Japan" finds an address that ends in 日本 too.
  It filters the lists already loaded, so nothing is
  asked of the server. When nothing matches it says "No places match that
  search." with Clear filters, and each opening starts with the box empty.
  While a saved place is open in the window, the box and the tabs are hidden,
  since neither changes it. Back to saved places returns to the same search.
- **Go again** lists every place ticked "Would go again" in its Rating
  section, on any of the person's trips not in the Bin, newest trip first,
  each with its trip and day (`listGoAgain` in `src/server/travel/saved-places.ts`).

**Editing a saved place** (Tyler, 6 Nov 2026: "Opens in the window"): in the
window, clicking a saved place's name opens it with Back to saved places above
it; on the Trips dashboard it opens in the right panel.

- **Its name,** in the window, is a box that saves 700ms after the last letter,
  when it's left, or on Enter. An empty name is refused and stays as typed. On
  the Trips dashboard it is written in the panel's header, with no Name box
  below: a click turns it into a box, Enter or leaving it saves, Escape keeps
  the old name, and an emptied one goes back to the saved name.
- **Its place** is the search New place has. A place picked from Google brings
  its website and phone, and replaces the old place whole, stars and price
  included. Its Google photo becomes the picture only when there is none. A
  place typed by hand gets no pin. Emptying the box clears the
  address and the pin, so it moves under "Not on the map" on the Places map.
- **A place already in Saved places is refused,** by the check that keeps one
  from being added twice: "Fuunji is already in Saved places." The box goes back
  to the place it had. One in the Bin doesn't count.
- **Its website, menu and phone** save when they're left, as an activity's do.
- **Its Google Maps link box** has Fill, and replaces its name, type and place,
  and its website and phone when the link has them. It fills the picture only
  when there is none, so an uploaded one stays.
- **Been here** marks somewhere visited before Travel ([The Trips
  dashboard](trips-dashboard.md)).
- Its type and picture (an upload or Unsplash, with the credit) save the
  moment they're picked, and its notes save themselves like any other note.
- The notes offer Image, Video and Link blocks but not Place or Map, because a
  saved place belongs to no trip; the server drops any that arrive.
- The server side is `updateSavedPlace` in `saved-places.ts` and
  `fillSavedPlaceFromLink` in `saved-place-link.ts`. The view is
  `saved-place-editor.tsx`, and the fields it shares with an activity are
  `place-link-fields.tsx`.

## Where it lives

`src/components/travel/activity-panel.tsx`, `activity-notes.tsx`, `activity-photos-row.tsx`, `saving-document.tsx`,
`activity-menu.tsx` and the `activity-*-fields.tsx` fields its rows open.
Saving is `src/server/travel/trips.ts` (`updateActivity`), saved places
`saved-places.ts`.
