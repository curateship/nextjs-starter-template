# What listings, events, posts and deals share

Each opens on the right of its own dashboard as a record that saves itself. They
were four windows until 18 Nov 2026. `shared-dashboards.md` has what every open record does.
Two fields are kept the same on purpose: the categories and the opening hours.

## Categories

Categories are chosen in a combobox: a box holding one chip per chosen
category, and a list that typing narrows.
`src/components/directory/category-combobox.tsx` draws it for listings, posts,
events and City tracker places, for the areas a person serves, and for Set a category in
Select. It replaced a
column of checkboxes on 25 Sep 2026.

- **Why it changed.** Eat Drink Toronto has 144 categories. As checkboxes that
  was a screen and a half of ticks to scroll past to reach the fields below,
  with the two or three chosen ones somewhere in the middle of it.
- **The chips are the answer.** Every chosen category is on screen without
  opening anything, and its × drops it.
- **A child is shown under its parent while searching**, as
  "Neighbourhood › Yorkville". Searching prints one row out of the middle of the
  tree, and the indentation that used to say whose child it was is not on screen
  any more. With no search typed, the list is the whole tree in order and the
  indentation is back.
- **Closing the box clears the search**, so the next open is the whole list
  rather than the last search still narrowing it.
- **Nothing about the saved data changed.** The same `category_relationships`
  rows are written, and the listing's primary category, the starred one in this box, still
  has to be one of the chosen ones.
- **The wheel works inside a window because the shell makes it work.** A window cancels
  every wheel turn outside its own content, and this list is a popover, so
  `PopoverContent` scrolls its own lists. It is the shell's behaviour, for every
  app, and the repo's `docs/shell/user-interface.md` explains it.

## Opening hours

A weekday is off, or has one start and one end. Nothing else.

There used to be an "Add a second time on Monday" button under each open day,
for a restaurant that serves lunch, shuts, and opens again for dinner. Tyler
removed it on 25 Sep 2026. `src/components/shared/weekday-hours-fields.tsx`
draws the days for both the listing's record and the deal's, so both lost it
at once. An owner's Opening hours box in the business dashboard is the same control
(`owner-opening-hours.md`), so an owner cannot ask for a second stretch either.

**A second stretch saved before then is ignored, not deleted.**
`cleanListingHours` reads a day's start and end and stops there, so a listing
that used to print "12 PM–2:30 PM, 5 PM–10 PM" now prints "12 PM–2:30 PM" and
"Open now" is worked out from that one stretch. The old value is still in the
row's JSON and nothing reads it. That matters for a handful of restaurants and
for any deal that copied its times from one.

**Nothing reads it includes the database.** The Deals page narrows itself to
"On now" in SQL while each card's words come from `dealNowText` in the browser,
and the two have to agree or the list hands back a deal the card then draws as
finished for the day. Both read a day's second stretch until 25 Sep 2026 and
both stopped on the same day. `src/server/promotions/filters.test.ts` plants a
second stretch straight into the column, past the cleaner, and holds the two
answers together.
