# Needs work

**Needs work** in Listings' Filter lists the published listings that are missing
something a visitor looks for (Tyler's pick, 24 Nov 2026: "Needs work list"). It was
a list of its own until 31 Dec 2026, and an old link to it opens the filter.

## What counts as missing

- **No photo:** no main photo.
- **No opening hours:** no day with both an opening and a closing time.
- **No description:** the long text on the listing's page has no words in it. An
  empty paragraph is still no description.
- **No category:** filed under no category.

Only published listings are in it. A draft is still being written, and a
closed listing has no page to improve.

## In the list

- **Anything missing,** or one gap: No photo, No opening hours, No description, No
  category. The filter is remembered with the others.
- **It narrows the tab that is open,** and only published listings have gaps.
- **The open listing shows the same gaps in orange:** its Hours, Description and
  Categories lines read Missing, and so does its photos line. The dot after its name
  is orange, and a click on it names them all. A draft or closed listing keeps the ordinary grey None.
- **Once the listing misses nothing** it leaves the list, and stays open on the right
  until another row is picked.
- **People and City tracker have the same filter,** each with gaps of its own
  (`people-dashboard.md`, `city-tracker-dashboard.md`).

## What owners see

Tyler's rule, 24 Nov 2026: "Only gaps they can fix".

- **An owner sees two of the four gaps:** the photo and the opening hours. Both are also in
  Needs you on their Overview (`front-dashboards.md`).
- **A missing photo:** "Your listing has no photo yet. Add one here, then
  send the change for approval.", straight above the Photo box.
- **Missing opening hours:** "Your listing has no opening hours yet. Add them
  here, then send the change for approval.", straight above the Opening hours
  box. The box joined the form on 23 Dec 2026 (`owner-opening-hours.md`), and
  until then an owner saw only the missing photo.
- **The other two gaps are the site's team's** to fill. An owner can ask for another
  category, and is never told one is missing.

## Where it is in the code

- `src/lib/directory/needs-work.ts`: the four gaps, their words,
  `listingGaps` for the open listing's orange lines, and `hasNoPhoto` and
  `hasNoHours` for the business dashboard. `needs-work.test.ts` holds `listingGaps`,
  `hasNoHours` and the filter's query to the same answer.
- `src/server/directory/needs-work.ts`: the query.

## Checking it

1. Open `http://localhost:3015/admin/listings?gap=any`. The list has only listings
   that miss something, nearly all of them opening hours.
2. Open a listing and add its opening hours on the Hours line, which is orange. When
   Changes reads Saved, the line has turned black.
