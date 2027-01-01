# Listing types

A type says what kind of place a listing is, such as Restaurant or Dentist.
Tyler asked for it on 21 Dec 2026: "Add a new field called "Type" because right
now theres no clean way to sepearte things like resturants and later if we want
to add lets say "Dentist"".

A type is a separate thing from a category. Categories say where visitors find
a listing when browsing, and a listing can be in many. A listing has one type
or none.

## What a type does

Tyler's answer on 21 Dec 2026 was "Just the line for now". A type shows on the
open listing's Type line, and since 31 Dec 2026 Listings' Filter can show one type.
The public site never shows it, and it does not decide which fields a listing has.

## Listing types

**Listing types** is a row in the Listings dashboard's left panel, at
`/admin/listings?section=types`. Events,
Posts, Jobs, Real estate, People and City tracker draw their own types with the
same list and the same record (`shared-dashboards.md`).

- **A type is a name and a colour.** The nine colours are the ones Travel uses
  for its activity types.
- **Each site has its own list**, as with categories and custom fields.
- **Two types on one site cannot share a name**, whatever the capitals. The
  second is refused with "This site already has a type called Restaurant."
- **The open type saves itself.** Its name saves while it is typed, and its colour
  when it is picked. The colour can be changed in the list too.
- **The order** is dragged by the grip at the start of a row, or moved with Move up
  and Move down.
- **Duplicate** makes a copy with a free name. The copy has no listings.
- **Deleting a type asks first** and says how many listings go back to None. No
  listing is deleted.

## Giving a listing its type

- **One listing:** the Type line near the top of the open listing. It drops the
  site's types and None.
- **Many listings:** Select on Listings, tick them, then Set a type. It
  sets one type, or None, on all of them (`changing-many-records.md`).
- **Listings from before 21 Dec 2026** start at None. Tyler picked "Set a type
  in Select" as the way to fill them in.
- **A missing type is never a gap.** The Type line reads None in grey, and
  Needs work does not list it.

## What carries a type along

- **Duplicating a listing** copies its type.
- **Merging two duplicates** keeps the type of the listing that stays.
- **Duplicating a site** copies its types, and each copied listing points at
  the new site's own copy of its type.

## Where it is in the code

- `drizzle/0173_cms_listing_types.sql`: the `directory_listing_types` table and
  `directory_listings.type_id`, which empties itself when its type is deleted.
  Live has had it since 21 Dec 2026.
- `src/lib/directory/listing-types.ts`: the colours and the longest name.
- `src/server/directory/listing-types.ts`: making, changing, copying and
  deleting a type. `setListingsType` in `src/server/directory/listings.ts`
  sets one on many listings.
- `src/components/directory/types/`: the list, the open type and New type, for every
  dashboard. `listings-dashboard/sections/types-section.tsx` hands it the listings'
  own.
- `src/server/directory/listing-types.test.ts`: the rules above, on two sites.

## Checking it

1. Open `http://localhost:3015/admin/listings?section=types`, click New type,
   and make Restaurant in red. It opens on the right.
2. Open `http://localhost:3015/admin/listings` and pick Restaurant on a
   listing's Type line. Changes reads Saved.
3. Go back to Listing types. Restaurant counts 1 listing.
4. Delete Restaurant. The question says 1 listing goes back to None.
