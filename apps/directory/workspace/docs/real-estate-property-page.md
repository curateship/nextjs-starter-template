# What sits on a property's page

A property's page at `/real-estate/<address>` holds more than the property.
Under it are the site's own places nearby, a payment estimate, properties like
it and the ones this browser opened before. It has a Compare tick, a price
that says when it came down, and a Report a problem link. Task real-estate/01,
Parts 25 to 31. `real-estate.md` covers the property itself and
`real-estate-finding.md` covers how a visitor gets to it.

The forms beside the property (Ask about this property, Book a viewing and
Apply to rent) and the open house lines in its card are in
`real-estate-enquiries.md`. The Save button beside Compare is in
`real-estate-saves-and-alerts.md`.

## On a phone

The forms come after the photos, units and everything else, so the property's
first card has a button for each one: Ask about this property, Book a viewing
and Apply to rent. A button shows only when its form is on the page. It scrolls
to the form, stopping below a header that stays on screen. From 1024 wide the
forms stand beside the property and the buttons are gone.

## The facts and the headings

- **The label says what is counted, so the figure is bare:** "3" over
  Bedrooms and "2.5" over Bathrooms. A studio says "Studio". Cards, Compare and
  My listings have no label beside the number, so they still say "3 bedrooms"
  or "3 bd".
- **Every heading on the page is the same weight.** The shell's card titles are
  lighter than "What's nearby" and "Similar properties", so this page makes its
  own as bold.

## What's nearby

A row of the site's own listings near the property, closest first, each with
how far it is.

- **It is the listing page's rule, not a second one.** Up to four published
  listings within 1 km, topped up from the property's neighbourhood.
  "Also nearby" in `directory-page-layout.md` has the rule in full. The
  heading here is "What's nearby", because nothing else on the page is a place.
- **A hidden address is measured from the spot a visitor is shown.** Distances
  from the real door would let somebody work out where the door is, so the
  moved spot is used. A test puts a place at the very door and reads 150 to
  400 m.
- **No row** on a property with no pin and no neighbourhood, on one that says
  "No longer available", or while the directory page is switched off or kept
  for members.

## Similar properties

Up to three active properties under the two columns.

- **The same tab and the same kind, nearest first.** A property with no pin
  comes after the ones that have one.
- **With none of its kind,** the three newest on the same tab.
- **A sale is never offered beside a rental.**
- **An ended property's page shows the row too.** Somebody who arrives at a
  sold house is looking for one like it.
- **No row** when nothing is left to offer.

## Recently viewed

The last properties this browser opened, on the Real estate page and under
each property.

- **The browser keeps the list.** It remembers eight ids and nothing else,
  with no account, and the row draws the three newest. The page a visitor is
  on is left out of its own row.
- **The cards are read fresh each time.** A property that has ended or been
  deleted is simply not there, and a renamed one shows its new name.
- **Clear** empties the list on that browser.
- **An ended property's page is not remembered,** because it could never be
  one of the cards.

## Monthly payment estimate

On a property for sale, the right column has a box that says what it would
cost a month.

- **It starts at** 20% down, 25 years, and the site's own rate. The visitor
  changes any of the three and the figure follows.
- **The rate is one box in Settings → Directory → Real estate,** "Rate for the
  payment estimate, in percent", such as 4.79. It saves when the box is left.
  With the box empty no page shows an estimate. A rate is from 0.01 to 30.
- **Left out** on a rental, a building, and a property that has ended.
- **The sum runs in the browser.** Nothing typed is sent or stored.
- **It is the Canadian sum.** A fixed-rate mortgage in Canada is compounded
  twice a year, so the monthly rate is not the yearly rate over twelve. A test
  holds the sum to two published figures: the Financial Consumer Agency of
  Canada's calculator gives $581.60 a month on $100,000 at 5% over 25 years,
  and a lender's table gives $2,908 on $500,000.
- **The figure is to the dollar.** Under it: "An estimate. It leaves out taxes,
  fees and insurance."

## Compare

A Compare tick sits on every card of the Real estate pages and on a property's
own page. Ticking fills a bar at the foot of the page, "2 properties to
compare", with Compare and Clear.

- **Up to four, kept in the browser,** with no account. A fifth is refused in
  words: "You can compare 4 properties at a time. Take one off to add this
  one."
- **Sale and rent never mix.** Ticking one from the other tab asks "Start a
  new comparison?", and Start again takes the others off.
- **`/real-estate/compare` shows them side by side:** photo, price, bedrooms,
  bathrooms, size, kind and neighbourhood, plus free from, lease, furnished,
  pets and what the rent includes on rentals. A row nobody in the comparison
  has an answer for is left out, and the rows line up across the columns.
- **A phone shows two at a time** and scrolls sideways to the rest. The page
  itself never scrolls sideways.
- **The line over them counts what is still up:** "2 properties for sale". Once
  one has ended it reads "3 properties, 1 sold", and one on its own "1
  property, sold", because a sold home is not for sale.
- **An ended property stays and says so:** Sold, Rented or No longer
  available, with no price. It keeps its photo only if it is shown as sold or
  rented, which is what its own page does.
- **A building** says "Varies by unit" for its rooms and counts its free units.
- **A property that is gone from the site** is taken off the list the next
  time the page opens.
- **When the properties can't be read,** the page says so with Try again,
  which reads the same ones again.
- **Search engines are told not to list the page.** It is one browser's own.

## Price drops

Nobody fills anything in. The site keeps every price an active property has
had, with its day, in `real_estate_price_changes`.

- **A drop counts** only when the new price is below every price the property
  had in the 30 days before it. A price raised and put back is not a drop.
- **The page shows** the old price crossed out and a "Price reduced" tag for 14
  days. The card has the tag.
- **An admin's edit and an approved change both count.**
- **Changes less than 10 minutes apart are one change.** A record saves itself
  while it is typed in, so "849000" can reach the server as "849" on the way.
  Without this a half-typed number would be a price the property had, and
  nothing could be below it for a month. Typed back to what it was, the change
  never happened.
- **The first price is where the history starts,** not a change. Every property
  that was active when this was added got its price written down as its first.
- **A building never says it was reduced.** Its price is its cheapest free
  unit's, which moves whenever a unit is rented.
- **A draft, a waiting property and an ended one keep no history.**

## Report a problem

"Report a problem" sits at the foot of an active property's page. It is the
link listings, events, deals and jobs have, and `listing-problem-reports.md`
covers the window, the limits and the queue.

- **A property's reasons:** Already sold or rented, Wrong details, Looks fake,
  Unfair wording, Something else.
- **Only a property that is up can be reported.** An ended page has no link,
  and the server refuses one that is not active.
- **Reports land in Admin → Listings → Reports,** where the Kind filter has
  Property. A report's row has Edit the property and See the page.
- **"Looks fake" and "Unfair wording" also show in Needs you** on the Real
  estate dashboard at once, with a red dot, ahead of what waits. Clicking one
  opens it on the Reports row. A fake ad takes somebody's deposit, and
  Ontario's Human Rights Code covers the wording of an ad for a home.
- **The reports are stored** in `directory_listing_reports`, with a
  `property_id` beside the other four.

## Where it lives

- `drizzle/0179_cms_real_estate_property_page.sql`: the price history, the two
  price drop columns, the rate, and `property_id` on the reports table.
- `src/server/real-estate/price-changes.ts`: writing a price down and working
  out a drop. `priceDropOf` reads it from the history alone.
- `src/server/real-estate/public.ts`: the page's nearby places, similar
  properties and estimate. `browser-lists.ts` has the reads behind Recently
  viewed and Compare.
- `src/server/directory/public.ts`: `listingsNearSpot`, the nearby rule for
  something that is not a listing.
- `src/lib/real-estate/`: `payment-estimate.ts` (the sum),
  `real-estate-browser-lists.ts` (what the browser keeps) and
  `real-estate-compare.ts` (the Compare page's rows).
- `src/components/real-estate/public/`: `payment-estimate.tsx`,
  `real-estate-compare.tsx` (the tick and the bar) and
  `recently-viewed-real-estate.tsx`.
- `src/routes/real-estate_.compare.tsx`: the Compare page.
- `src/lib/api/real-estate/reports.ts`: the report door.

## Trying it

The local samples on Eat Drink Toronto:

- A reduced property with every row:
  `http://eat-drink-toronto.localhost:3015/real-estate/semi-on-carlaw-avenue`
- The Compare page, after ticking Compare on a few cards:
  `http://eat-drink-toronto.localhost:3015/real-estate/compare`
- The rate box: `http://localhost:3015/admin/settings/directory`
- The reports, with Needs you on the left:
  `http://localhost:3015/admin/real-estate` and
  `http://localhost:3015/admin/listings?section=reports&kind=property`
