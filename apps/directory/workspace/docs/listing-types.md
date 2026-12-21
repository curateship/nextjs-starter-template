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
open listing's Type line and nowhere else. The public site never shows it, the
Listings filter does not use it, and it does not decide which fields a listing
has.

## The Types row

The Types row sits after Categories on the Listings dashboard, at
`/admin/listings?section=types` (Tyler: "A Types row").

- **A type is a name and a colour.** The nine colours are the ones Travel uses
  for its activity types.
- **Each site has its own list**, as with categories and custom fields.
- **Two types on one site cannot share a name**, whatever the capitals. The
  second is refused with "This site already has a type called Restaurant."
- **The open type saves itself.** Its name is typed in the header and saves
  when the box is left. Its colour is a line that saves when picked.
- **Duplicate** makes a copy with a free name. The copy has no listings.
- **Deleting a type asks first** and says how many listings go back to None. No
  listing is deleted.

## Giving a listing its type

- **One listing:** the Type line, at the top of the open listing. It drops the
  site's types and No type.
- **Many listings:** Select on the Listings row, tick them, then Set a type. It
  sets one type, or None, on all of them (`changing-many-records.md`).
- **Listings from before 21 Dec 2026** start at None. Tyler picked "Set a type
  in Select" as the way to fill them in.
- **A missing type is never a gap.** The Type line reads None in grey, and the
  Needs work row does not list it.

## What carries a type along

- **Duplicating a listing** copies its type.
- **Merging two duplicates** keeps the type of the listing that stays.
- **Duplicating a site** copies its types, and each copied listing points at
  the new site's own copy of its type.

## Where it is in the code

- `drizzle/0173_cms_listing_types.sql`: the `directory_listing_types` table and
  `directory_listings.type_id`, which empties itself when its type is deleted.
  It is owed on live until the next deploy runs it.
- `src/lib/directory/listing-types.ts`: the colours and the longest name.
- `src/server/directory/listing-types.ts`: making, changing, copying and
  deleting a type. `setListingsType` in `src/server/directory/listings.ts`
  sets one on many listings.
- `src/components/directory/listings-dashboard/sections/types-section.tsx`: the
  row and the open type.
- `src/server/directory/listing-types.test.ts`: the rules above, on two sites.

## Checking it

1. Open `http://localhost:3015/admin/listings?section=types`, click New type,
   and make Restaurant in red. It opens on the right.
2. Open `http://localhost:3015/admin/listings` and pick Restaurant on a
   listing's Type line. The footer says Saved.
3. Go back to Types. Restaurant counts 1 listing.
4. Delete Restaurant. The question says 1 listing goes back to None.
