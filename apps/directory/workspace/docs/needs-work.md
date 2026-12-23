# Needs work

The Needs work row of the Listings dashboard lists the published listings
that are missing something a visitor looks for (Tyler's pick, 24 Nov 2026:
"Needs work list"). It sits after Duplicates in the Dashboards block, and its
pill counts the listings.

## What counts as missing

- **No photo:** no featured photo.
- **No opening hours:** no day with both an opening and a closing time.
- **No write-up:** the long text on the listing's page has no words in it. An
  empty paragraph is still no write-up.
- **No category:** filed under no category.

Only published listings are in it. A draft is still being written, and a
closed listing has no page to improve.

## The row

- **Each row** has the listing's photo, its name, its address part and a chip
  per gap: "No photo", "No opening hours", "No write-up", "No category".
- **A to Z** by name, 25 to a page.
- **Search** finds a name. **Filter → Missing** narrows the row to one gap,
  and it is remembered with the row's other filters.
- **No Mass select.** Nobody fills these in bulk, so there is nothing to tick
  rows for.
- **The open listing shows the same gaps in amber**, here and on the Listings
  row (Tyler's pick, 21 Dec 2026): Hours, Write-up and Categories read None in
  amber, and the photos row says No photo. A draft or closed listing keeps the
  ordinary grey None.
- **The right-click menu** opens the listing on the Listings row.
- **The right panel is the listing itself**, the same record the Listings row
  opens, so a gap is filled where it is seen. The record saves itself. Once
  the listing misses nothing it leaves the list and the pill drops by one,
  and it stays open on the right until another row is picked.

## What owners see

Tyler's rule, 24 Nov 2026: "Only gaps they can fix".

- **An owner's change form on My listings has a Photo box and an Opening
  hours box**, and none for the write-up or the categories. So an owner sees
  two of the four gaps.
- **A missing photo:** "Your listing has no photo yet. Add one here, then
  send the change for approval.", straight above the Photo box.
- **Missing opening hours:** "Your listing has no opening hours yet. Add them
  here, then send the change for approval.", straight above the Opening hours
  box. The box joined the form on 23 Dec 2026 (`owner-opening-hours.md`), and
  until then an owner saw only the missing photo.
- **The other two gaps are the site's team's** to fill from this row.

## Where it is in the code

- `src/lib/directory/needs-work.ts`: the four gaps, their words,
  `listingGaps` for the open listing's amber lines, and `hasNoPhoto` and
  `hasNoHours` for My listings. `needs-work.test.ts` holds `listingGaps`,
  `hasNoHours` and the row's query to the same answer.
- `src/server/directory/needs-work.ts`: the query and the pill's count.
- `src/components/directory/listings-dashboard/sections/needs-work-section.tsx`:
  the row.

## Checking it

1. Open `http://localhost:3015/admin/listings?section=needsWork`. 87 of Eat
   Drink Toronto's local listings are in it, nearly all for opening hours.
2. Filter → Missing → A photo leaves Eataly Ristorante alone.
3. Open a listing, add its opening hours on the Hours line, which is amber,
   and wait for Saved. The line turns black. The row leaves the list.
