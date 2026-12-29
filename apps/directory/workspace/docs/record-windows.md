# The four record windows

A deal opens as a window over its list. Listings, events and posts open on the
right of their own dashboards, as records that save themselves: listings since
18 Nov 2026 (`listings-dashboard.md`), events since 19 Nov (`events-dashboard.md`)
and posts since 29 Dec (`posts-dashboard.md`). The four are separate files, but three things in them are the same thing and are kept
the same on purpose: the link to the public page, the categories field, and
the cover image. A listing's record is the one the other three follow.

## The link to the public page

Beside the title, after the Published or Draft badge, sits an icon that opens
that record's public page in a new tab. Tyler asked for it on 25 Sep 2026.
`src/components/shared/record-preview-link.tsx` draws it for all four windows.

- **It points at the saved address, never the typed one.** An address edited in
  the form and not yet saved is not a page yet, so the link would open "not
  found". `/directory/joes-diner`, `/events/porch-sale`, `/posts/<slug>` and
  `/deals/<slug>` are the four shapes.
- **A draft has no public page, so the icon says so instead of opening one.** A
  draft's address answers "not found" to everybody, an admin included. The icon
  is still there and still pressable, and pressing it puts "A draft has no
  public page. Publish the event and the link opens it." in an error toast. It
  is never greyed out, because a greyed-out button cannot explain itself.
- **A post is different.** Its icon always opens something: the public page, or
  a page only admins can open when it is a draft or has a change waiting
  (`posts-dashboard.md`).
- **A closed listing's icon opens its page**, because a closed listing keeps
  its page.
- **A record being created has no icon at all**, because there is nothing saved
  to look at.

## Categories

Categories are chosen in a combobox: a box holding one chip per chosen
category, and a list that typing narrows.
`src/components/directory/category-combobox.tsx` draws it in every window that
files things under categories, which is the listing, post and event records and
the Set a category window behind the dashboards' Change button. It replaced a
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
- **The wheel works in here because the shell makes it work.** A window cancels
  every wheel turn outside its own content, and this list is a popover, so
  `PopoverContent` scrolls its own lists. It is the shell's behaviour, for every
  app, and the repo's `docs/shell/user-interface.md` explains it.

## The cover image

Every one of the four windows uploads its picture into a square field, 92px
across, through the shared `ImageUpload` with `aspect="square"`. A post's Photo
row adds a box for the spot every crop keeps in view. Events, posts
and deals were 16:9 and 240px wide until 25 Sep 2026, so the same picture was
cropped one way on a listing and another way two windows along.

The public pages are unaffected and always were: a card crops what it is given
to its own shape (3:2 on the listing, event and deal grids, 4:5 on the post
grid), so the admin field's shape decides what the cropper offers, not what a
visitor sees.

## Opening hours

A weekday is off, or has one start and one end. Nothing else.

There used to be an "Add a second time on Monday" button under each open day,
for a restaurant that serves lunch, shuts, and opens again for dinner. Tyler
removed it on 25 Sep 2026. `src/components/shared/weekday-hours-fields.tsx`
draws the days for both the listing's record and the deal window, so both lost it
at once. An owner's Opening hours box on My listings is the same control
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
