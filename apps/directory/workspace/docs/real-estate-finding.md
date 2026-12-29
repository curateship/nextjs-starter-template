# Finding a property

How a visitor finds a property on a site: the search box, the filters, the
order, the map, neighbourhood pages, a hidden address, the New tag, and every
other place a property turns up. Task real-estate/01, Parts 15 to 24, built
22 Dec 2026. `real-estate.md` covers the property itself.

## Everything is in the address

- **Each filter, the order, the tab and the page number are in the page's
  address,** such as `/real-estate?tab=rent&max=2500&beds=2&pets=yes&sort=price_low`.
  A reload keeps them, Back undoes one, and the address can be sent to
  somebody.
- **The server reads the address again and filters there.** The browser never
  holds a list it then narrows, so nothing a visitor may not read is ever sent.
- **One rule filters every public list.** `realEstateMatching` in
  `src/server/real-estate/public-filters.ts` is used by the cards, the map,
  the counts on the tabs and the counts beside the site's own fields.
- **A filter that names nothing is ignored.** A kind that was deleted, a
  neighbourhood that is gone or a listing that closed still opens the page
  with every property, not an empty one.

## The search box

- **One box searches the title, the street address, the neighbourhood's name
  and the kind's name.**
- **"Town, city, or postal code" with a distance** is the directory's own box. It
  narrows to properties within that many kilometres and adds **Nearest** to
  Sort by. It needs the site's map key, like the directory's.

## Filters

The **Filters** button opens one panel. Its number says how many are on.

- **Price** on For sale, **Rent for a month** on For rent: a lowest and a
  highest, in whole dollars. A typed price is read when its box is left or
  Enter is pressed. "$2,400", "900k" and "1.2m" are read as $2,400, $900,000
  and $1,200,000, and cents are dropped. Words that are no price put the box
  back to what it was.
- **Bedrooms:** Studio, 1+, 2+, 3+, 4+. Studio means exactly none. The others
  mean at least that many.
- **Bathrooms:** 1+, 2+, 3+.
- **Kind:** the site's kinds of property.
- **Neighbourhood:** only the neighbourhoods that hold a property right now.
  Eat Drink Toronto has 78, and a chip that opens an empty list is a dead end.
- **For rent only:** **Free by** a day, **Furnished** and **Pets allowed**.
- **Free by leaves out a rental with no day given.** Nobody said when it is
  free, so the site does not claim it is. The panel says so under the box.
- **The site's own fields** that an admin ticked **Use as a filter** in
  Admin → Real estate → Custom fields. A choice is a row of its answers. Yes
  or no fields sit together under their section's name, each with how many
  properties it would leave. A box that would leave none is not offered.
- **A building matches when one free unit fits everything at once.** A
  building with a two bedroom at $3,400 and a studio at $1,900 is not a
  match for "2+ bedrooms under $2,000".
- **Price, Free by, Furnished and Pets allowed never cross the two tabs.**
  Clicking the other tab keeps the bedrooms, bathrooms, kind, neighbourhood,
  search and the site's own fields, and drops those four. A $900,000 ceiling
  means nothing for a rent.
- **Clear all** takes every filter in the panel off and keeps the search and
  the order.
- **"Open house this weekend"** is not in the panel. It is a chip above the
  cards, kept across the two tabs (`real-estate-enquiries.md`).

## Order

- **Sort by:** Newest, Price low to high, Price high to low, and Nearest once
  a place is picked.
- **Newest goes by the day a property went up,** so Keep it up does not move
  an old property to the top.
- **A building is ordered by its cheapest free unit.**
- **A featured property comes first whatever the order,** with a Featured
  tag on its photo (`real-estate-featured.md`).

## Email me new ones

A button beside Filters keeps the tab and the kind, neighbourhood, price and
bedrooms in view as an alert, and new matches are emailed once a day. It is
lit while an alert for exactly that view exists.
`real-estate-saves-and-alerts.md` has the rules.

## The New tag

- **A property is New for its first 7 days up,** on its card and beside its
  price on its own page. `NEW_TAG_DAYS` in
  `src/lib/real-estate/real-estate-fields.ts` holds the number.

## The map

- **Cards and Map** is a switch on the Real estate page, shown only while the
  site's Map is on in Settings → Directory and a Map display key is saved.
- **Each marker is the property's price,** written short: $949K, $1.4M,
  $2,400. A click opens a small card that links to the property.
- **The map draws up to 100 properties** that match the filters. Past that it
  says "Showing 100 of 240 properties on the map", and it says how many have
  no place on the map yet.
- **No Map display key is saved locally or on live,** so the map has not been
  opened in a browser. Its markers are covered by tests only.

## Neighbourhoods

- **A property's neighbourhood is one of the site's neighbourhood
  categories,** the children of the category picked in Settings → Directory →
  Neighbourhoods. A site with none picked has no Neighbourhood box anywhere.
- **It fills itself in from the street address** when the map knows the area,
  and only while the property has none. A neighbourhood somebody picked is
  never changed.
- **Each neighbourhood has a page** at `/real-estate/neighbourhood/<its
  address part>`, headed "Homes for sale in Leslieville" or "Homes for rent in
  Leslieville", with the two tabs, the filters and the order. The
  Neighbourhood filter is left off there, because the page is the
  neighbourhood.
- **A name that is no neighbourhood is a 404.**
- **A property's card and page name its neighbourhood** after the address, and
  on the page the name links to that neighbourhood's page.
- **A category that stops being a neighbourhood stops counting.** The property
  keeps what was saved, and no page, filter or card shows it.

## Hide the exact address

- **A tick on the property,** for the admin, an agent and somebody using Post
  a property: "Hide the exact address".
- **Visitors see the street with no number and no unit,** such as "Queen St W,
  Toronto, ON M6J 1H9".
- **The line under the tick shows what visitors will read,** once the tick is
  on and an address is typed: Visitors see "Queen St W, Toronto". So a number
  the rule did not find is seen before the property is sent.
- **What is taken off is the front of the address:** a unit written first,
  such as "Unit 3," or "Apt 4B -" or "#3", and then the street number. So
  "48 Queen St W" and "Unit 3, 48 Queen St W" both read "Queen St W". A street
  whose own name starts like a unit, such as Flat Rock Rd, is left whole.
- **A number written anywhere else is not found.** "Queen St W 48" shows as
  typed. The search uses the same rule as the page, so the two never disagree.
- **The map shows a circle 150 to 400 metres from the door,** never the door.
  The spot is picked once and saved, so it does not move between visits and
  nobody can average it back to the door. It is picked again only when the
  address changes.
- **The door never leaves the server.** The cards, the map, the property's
  page, the search and the suggestions are all built from the shown address
  and the shown spot. Searching for the house number finds nothing.
- **Distance goes by the shown spot,** so "Nearest" cannot be used to find the
  door either.
- **An admin still sees the whole address** in the record, with ", hidden from
  visitors" after it.

## Where else a property turns up

Each of these follows the Real estate page's switch in Admin → Pages.

- **The site's search page and the search box's suggestions:** active
  properties, named with their price, such as "Semi on Carlaw Avenue,
  $949,000", marked Property. Up to three in the suggestions. Only while the
  Real estate page is open to everyone.
- **The sitemap:** active properties in their own numbered files at
  `/real-estate-sitemaps/0` and on, and each neighbourhood page that holds a
  property in the flat part (`sitemap-files.md`). Only while the page is open
  to everyone. A sold or ended property is in neither.
- **The feed,** `/feed.xml`: the newest active properties with the listings,
  posts, events, guides and jobs, each dated by the day it went up. Only while
  the page is open to everyone.
- **A home page row, Properties** (`home-page-rows.md`).
- **A listing's page:** a box headed "For sale and for rent" with the three
  newest properties that listing posted, and "See all N properties" when
  there are more, which opens the Real estate page narrowed to that listing.
  The box and the row are shown to whoever may read the Real estate page.

## Recently sold and rented

- **`/real-estate/sold`** lists properties marked sold or rented with "Show it
  as Sold on the site" ticked, for 12 months from the day they ended, newest
  first, 24 to a page.
- **A card shows Sold or Rented with the day, the title and the
  neighbourhood.** No price, rent or street address is on the page or in what
  the server sends for it.
- **Whoever ticked it can untick it later.** An admin has **Stop showing as
  Sold** or **Stop showing as Rented** in the property's ⋮ menu. An agent has
  **Stop showing it as sold** or **Stop showing it as rented** on the
  property's card on My listings, and so has somebody on their private page. The property stays ended and leaves the
  page at once.

## Typical prices by area

- **`/real-estate/prices`** is one table for sales and one for rentals: the
  neighbourhood, the kind, the middle price, and how many properties it is
  drawn from.
- **These are asking prices,** and the page says so. The site never learns
  what anything sold for.
- **The middle price, not the average,** so one mansion does not move it.
- **A line needs at least 5 properties** of one kind in one neighbourhood.
  Fewer says nothing true and could point at one home.
- **What counts:** properties that are up now, and ones that ended in the last
  12 months unless an admin took them down. Each unit of a building counts
  once, rented or not, and the building itself does not.
- **The numbers are worked out once an hour.**

## The two links under the cards

- **"Recently sold and rented" and "Typical prices by area"** sit under the
  cards on the Real estate page. Each shows only while its page holds
  something.

## The picture and words of a shared link

- **A property with a photo is shared with its own photo.** The words under
  the picture lead with the price, rooms and neighbourhood, such as
  "$949,000 · 3 bd · 2 ba · 1,380 sq ft · Leslieville".
- **A property with no photo gets a drawn card** with those words, at
  `/real-estate/share-image/<address part>`.
- **An ended property says Sold, Rented or No longer available,** with no
  price.
- **A hidden address is hidden here too.**

## Where it lives

- `drizzle/0178_cms_real_estate_finding.sql`: the neighbourhood, the hide
  tick and the saved spot.
- `src/server/real-estate/public-filters.ts`: the one rule that filters, and
  the order.
- `src/server/real-estate/public-lists.ts`: search, suggestions, the sitemap,
  the feed, the newest cards for a row or a listing, Recently sold and
  Typical prices.
- `src/server/real-estate/neighbourhoods.ts`: the site's neighbourhoods and
  the spot a hidden address is shown at.
- `src/lib/real-estate/real-estate-page.ts`: what the address may hold and how
  it is read.
- `src/components/real-estate/public/`: the page, the Filters panel, the map
  and a listing's box.
- **Tests:** `src/server/real-estate/finding.test.ts` and
  `src/lib/real-estate/real-estate-page.test.ts`.

## Trying it

Eat Drink Toronto holds sample properties locally. Their pins were written in
by hand, because no geocoding key is saved locally.

1. Open http://eat-drink-toronto.localhost:3015/real-estate, click **Filters**
   and pick 3+ bedrooms. Type 1000000 as the highest price and press Enter.
   One card is left, and the address holds `beds=3&max=1000000`.
2. Click **For rent**. The bedrooms stay and the price is gone.
3. Open http://eat-drink-toronto.localhost:3015/real-estate?tab=rent and try
   Free by, Furnished, Pets allowed and Parking.
4. Open http://eat-drink-toronto.localhost:3015/real-estate/neighbourhood/leslieville
5. Open http://eat-drink-toronto.localhost:3015/real-estate/two-bedroom-on-queen-west
   for a hidden address. No number shows. The record at
   http://localhost:3015/admin/real-estate?tab=active still has it.
6. Open http://eat-drink-toronto.localhost:3015/real-estate/sold and
   http://eat-drink-toronto.localhost:3015/real-estate/prices
7. Open http://eat-drink-toronto.localhost:3015/directory/43-down for the
   "For sale and for rent" box.
8. Type "Carlaw" into the search box on
   http://eat-drink-toronto.localhost:3015/directory
9. Open http://eat-drink-toronto.localhost:3015/real-estate-sitemaps/0
