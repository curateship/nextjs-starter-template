# The trip's left panel

The trip's left panel shows the trip itself: the header, then the
description. The header has the collapse icon, the trip's name, then the ⋮ that
opens Trip settings.

- **The collapse icon** hides the panel (Tyler, 19 Dec 2026: "Replace the arrow
  in top left panel with collapsible icon"). With the panel hidden, the middle
  header starts with the same icon, which brings it back.
- **The back arrow to Trips** is in the middle header, before the tabs (Tyler,
  19 Dec 2026: "move the arrow icon to the middle tab"), so it stays in reach
  with the left panel hidden. It is the shell's arrow (`HeaderBack`), the same
  one every app's header has, and so is the one on a trip's list of places.
- **The trip's name** is in the header, written in place as an activity's is.
  Click it and type: Enter or leaving it saves, Escape puts it back, and an
  emptied name goes back to the saved one. A refused save keeps what was typed
  and says why. It is read only with no signal. Trip settings still has its Name
  row. The name stays between the two icons however narrow the panel is (Tyler,
  1 Jan 2027, of the line under them it had: "should not be down here"). One that
  doesn't fit is cut with "…" and shows whole while pointed at. It is
  `NameInPlace` in `saving-fields.tsx`.
- **The cover photo** lies faintly behind the top of the panel, the way
  Project's banner does, with its Unsplash credit under the description. It is
  set in Trip settings → Cover photo and shows as a small picture in the Trips
  table (see [Trips and the trip page](trips-and-the-trip-page.md)).
- **The description** sits under the header, written in place in the shell's
  editor, with its toolbar over selected words (task "Misc": "I want to also
  inline edit discription with tiptap editor"). It saves 700ms after the last
  letter and when it's left, and a save that fails is tried again, as an
  activity's notes are ([Activities](activities.md)). It is the only place the description is
  written. Trip settings doesn't have it. It reads at 15px, as
  every other note does (Tyler, 19 Dec 2026, of the 13px it was: "text is too
  small"). Writing that opens a side panel keeps 15px above its first line,
  here and in an activity's notes ("needs more spacing here"), and a block that
  opens it sits straight under the header.
- **The Places block** is on every trip's left page, at the top until it is moved. It lists the
  trip's types with how many places each has, and a click opens that list in the middle
  ([Places on a trip](places-on-a-trip.md)). It works while the blocks are locked.
- **Lock blocks** in the ⋮ makes the description read only, its words and
  its blocks, until Unlock blocks (Tyler, 7 Nov 2026: "add lock blocks
  button"), as Project's Lock the notes does for a page. While it's locked
  nothing can be typed, no "/" list opens, and
  blocks have no ⋮ or bin, so the budget can't be changed there either. It reads at full strength, not faded the way a
  note is with no signal (Tyler, 7 Nov 2026: "Why is there a shade overlay
  when the left panel is locked?"). The Budget block still folds and switches between
  By day and By type, since those change nothing on the trip. The server
  refuses a new description while it's locked, with "The trip's blocks are
  locked. Unlock them from the trip's ⋮ first." The trip's own notes in
  a Notes block aren't locked, so one can still be opened and written in. The
  lock is `description_locked` on `travel_trips` (`drizzle/0108_travel_trip_blocks_lock.sql`), and Duplicate
  copies it.
- **Money** is the Budget block, put in the description, or any note on the
  trip, by typing "/" (Tyler, 7 Nov 2026: "turn this bottom card into a
  budget block"). It was a folding card in the panel's footer, so the panel
  has no footer now and the description takes all of it. The block is
  described in [Notes and the "/" blocks](notes-and-blocks.md). The budget
  itself is still the trip's own (`budget_cents` on `travel_trips`), so a
  trip keeps its budget without a block, and a trip with no block shows no
  money in the panel until one is added.

## Notes

The trip's notes are a block in the description (Tyler, 19 Dec 2026: "Remove
the notes in the left panel top header and conver that to a block instead").
This replaced the note icon of 2 Nov 2026 in the header.

- **Adding it:** type "/" in the description and pick Notes. It goes in "Only
  where I add it" (Tyler, 19 Dec 2026): a trip whose description has no Notes
  block shows no list, and its notes are kept. Adding the block brings them
  back. A description holds one.
- **A note opens over the description,** in the whole panel, with Back to notes
  under it. A note opened from the Photos tab or the Trips dashboard on a trip
  with no Notes block says Back to description instead. The panel comes forward
  with it when it was folded away, or behind another panel under 1280px wide.
- **An open note has Pin, Duplicate and Delete at its foot,** as buttons with words, in a light
  grey strip that stays in view (Tyler's rule for side panels: words at the foot, no ⋮ for a few
  items). They are the same three a right-click on its row gives, here and on the picked trip in
  the Trips dashboard. Pin stays on
  the note and turns into Unpin. Duplicate opens the copy. Delete sends the
  note to the trip's bin and goes back to the list. One that is refused says
  why and leaves the note open. With no signal they are hidden.
- With no notes, the block says "No notes yet." over the New note button.
- With notes, they're listed by first line and the day each last changed, on
  the reader's own clock (`local-day.tsx`),
  pinned notes first, then newest first, one line each, with a New note button under them. Five
  show, then "Show all 12".
- Right-click a note in the list, or press and hold it on a phone, for Pin (or
  Unpin), Duplicate and Delete
  (Tyler, 3 Nov 2026: "add right click feature to delete and duplicate note
  in the notes list").
- **Pinned notes** (Tyler, 6 Nov 2026: "Right-click, many pins") sit at the
  top of the list with an amber pin before their first line (Tyler, 6 Nov
  2026: "pinned icon should be ember", the rating stars' amber), newest change first
  among them. Any number can be pinned. Pinning doesn't change the day a note
  last changed. A duplicate starts unpinned; a note put back from the bin
  keeps its pin. The pin is `pinned_at` on `travel_trip_notes`.
- **Delete puts a note in the trip's bin** (Tyler, 6 Nov 2026: "Same Bin as
  cards"), and does not ask first, because Put back returns it. The note waits 30 days in the same Bin as deleted cards (the
  ⋮ after the board's tabs), listed as "Note", with Put back and Delete for
  good (which asks on the row first), then goes for good the next time the
  Bin opens after 30 days. Put all back returns notes with the cards (see
  [The day board](the-day-board.md), "The bin"). Each opening starts on the
  loading line, never on the last opening's error or list. A binned note isn't in
  the list or the Photos tab, can't be written in, and doesn't count toward
  the 200. Putting one back when the trip already holds 200 is refused. The
  bin is `deleted_at` on `travel_trip_notes`
  (`drizzle/0107_travel_trip_note_bin_and_pin.sql`).
- A new note opens with the cursor in it. A note is written in the shell's
  editor and saves itself.
- The header keeps the trip's name while a note is open.
- At most 200 notes a trip, not counting the bin. They live in
  `travel_trip_notes`, one row each, the editor's document as JSON text. The
  server side is `src/server/travel/trip-notes.ts`.

## What went

Tyler removed these on 2 Nov 2026, with their tables
(`drizzle/0099_travel_remove_booking_and_journal.sql` and
`drizzle/0100_travel_misc.sql`): the journal, the packing list, Before you go,
the emergency card, the trip's documents, the card holding the trip's name,
destination and dates, and the sample trip's own note with Delete sample. The
sample trip is deleted like any other trip, from the Trips table or Trip
settings.

## Trip settings

The ⋮ at the top of the panel opens Trip settings as a dropdown, not a
window (Tyler, 3 Nov 2026: "change this to 3 vertical dot and isntead of
modal, make it into a dropdown"). Since 1 Jan 2027 it is the shell's flat ⋮,
the one every dashboard's left panel has.

- **Its shape:** 20.4rem wide, never past the screen less 2rem. One tab,
  Settings. Under it Trip, Dates and Details fold, and this browser remembers
  which are open. Each row is an icon, a name and its value, and "None" in grey
  where it is empty.
- **A row drops its own small box or list** under it, with the menu still there
  (Tyler, 1 Jan 2027: "Simple fields in the 3 dot dropdown does not need open its
  own panel. Those are reserved for settings with a lot of options"). Where there
  is a choice one click picks it, saves and shuts the list, which drops under the
  value at the right edge ("should appear on the right side"). Only Cover photo,
  Repeats and Rate the trip take the menu's place, under a back arrow.
  One box is open at a time: a click on another row, or anywhere else in the menu, shuts
  the last one and saves what was typed in it. A field
  asks for that with `panel` in `useTripFields`.
  - **Trip:** Name, Destination, Tags and Cover photo.
  - **Dates:** Start date opens the month, with Clear under it. End date is
    under it (Travel features 6, part 13): a later day adds empty days at the
    end, and an earlier one takes days off the end. When those days hold
    activities it asks first, in the month's place, with Send to Ideas and
    Delete them, the same question as Remove this day. Only days from the start
    date to 365 days on can be picked (60 until 19 Dec 2026). A trip with no
    start date has no End date and no Weekends row. The change is all or nothing
    (`setTripEnd` in `src/server/travel/days.ts`). Time zone has a search box
    over the zones. "tok" finds Asia/Tokyo and "Japan" does too. The arrow keys
    move through the matches with the cursor still in the box, and Enter takes
    the marked one. Available time, Weekends, Show times every and Time between
    activities are the hours ([The day board](the-day-board.md)).
  - **Details:** Status with its coloured dot, Currency and Getting around
    (walk, transit or drive, used for travel times). Currency has a search box:
    "yen" finds JPY. Each one is named, such as "ISK · Icelandic Króna", from
    the browser's own list of names (`currencyLabel` in
    `src/lib/travel/rules.ts`), and the row keeps the short code. Repeats is
    under them on a trip that has some, and says how many. It opens a list of
    them ([Repeat activities](repeat-activities.md)).
  - **A long list opens on its ticked row.** Only the list's own box moves,
    never the page behind (`tickedRowRef` in `src/lib/travel/ticked-row.ts`).
- **The foot** has Rate the trip, Lock blocks (Unlock blocks while locked), then
  Delete in red (Tyler, 1 Jan 2027: "This should be in footer", "delete always
  bottom"). It stays in view while the rows scroll, on a phone too.
- **Saving:** every field saves itself. There is no Save button. An empty
  name is refused with "Give the trip a name." Closing the menu leaves the
  field being typed in first, so its save lands.
- **Escape** shuts what a row opened, throws away words not saved yet, and from the list of rows shuts the menu. Using a
  box opened from inside, such as the media library or Unsplash, doesn't close
  the menu.
- **Cover photo** has the shell's tiles, None, Sky and the trip's own photos,
  then one button, Add a photo, which offers Upload or Unsplash. With no
  Unsplash key it opens the media library straight away
  (`src/components/travel/photo-source.tsx`, also an activity's and a place's).
  In Trip settings the button is in the view's grey footer, under the tiles
  (Tyler, 1 Jan 2027: "make sure bottom buttons in the 3 dot dropdown are in the
  footer"). In the picked trip's Cover photo line on Trips it is still under the
  tiles, since that small box has no footer.
- **Tags are ticked.** The list is every tag on the person's trips outside the
  Bin, this trip's first, under a box that finds one or adds a new one on Enter.
  Each tick saves by itself. Until 1 Jan 2027 it was a box with commas.
- **The same fields are the lines of a trip picked on the Trips dashboard.**
  Both are drawn from `useTripFields` in `src/components/travel/trip-fields.tsx`,
  so a field is never in one and missing from the other.
- **Capital letters don't make a new tag.** A tag typed as "beach" is saved as
  "Beach" when another trip has it that way, and one trip never holds both.
  When other trips have both spellings, the one typed exactly wins, then the
  one on the most trips. A tag on this trip alone can still change its
  capitals. Tags saved twice before 22 Dec 2026 stay until their trip's tags are
  changed. The rule is `spellTags` in `src/lib/travel/tags.ts`, and the server
  applies it.
- Delete moves the trip to the Trips table's Bin, then opens Trips on its
  Bin tab with the trip picked (see [The Trips dashboard](trips-dashboard.md)).
- The number of days changes on the board, a day at a time, or with End date.
- With no start date, the Calendar tab has its own date picker that saves
  the start date.

## Where it lives

`src/components/travel/trip-details-panel.tsx`, `trip-notes-panel.tsx`,
`trip-notes-list.tsx`, `saving-document.tsx`, `remove-days.tsx` and
`trip-menu.tsx`. The menu
is the shell's `TabbedMenu` and `MenuBand` (`src/components/shared/notes/`),
with the trip's own fields in `trip-fields.tsx`. The gutters are the shell's,
in `src/lib/layout/panel-gutter.ts`.
Notes are `src/server/travel/trip-notes.ts`. The Budget block is
`trip-budget-card.tsx`, its totals `src/lib/travel/budget.ts`.
