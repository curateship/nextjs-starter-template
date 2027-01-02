# Featured properties

A featured property comes first in its list with a Featured tag. An admin can
feature one for free, and an agent can pay for a spot. Task real-estate/01,
Parts 42 and 43. `directory-saves-featured-outreach.md` covers featured plans
and payments for every kind, and `featured-spot-in-one-category.md` covers
selling a set number of spots.

## The rules from the task file (Tyler's picks, 22 Dec 2026)

- **"An admin's free switch on an active property, and a paid plan for
  posters."**
- **"A plan has days. The spot ends after them or when the property ends,
  whichever is first, as deals do."**
- **"A featured property comes first on its tab, with a Featured tag."**
- **"A cheaper plan that sells the top of one neighbourhood's page, with a
  set number of spots."**

## What featured does

- **First, whatever the order.** A featured property leads its tab of the
  Real estate page under Newest, Price and every other order.
- **A Featured tag on the card's photo.**
- **Only on the Real estate page and a neighbourhood's page.** A home page
  row, a listing's box, Similar properties, Recently viewed, the feed and the
  sitemap show no tag and keep their own order.
- **Featured properties among themselves** keep the order the visitor picked.

## The admin's free switch

- **Where:** the Featured line on an open property that is up, in Admin →
  Real estate. Its two choices are Featured and Not featured.
- **Only a property that is up can be switched on.** Anything else answers
  "Only a property that is up on the site can be featured."
- **It counts in both places a featured property leads:** the Real estate
  page and its own neighbourhood's page.
- **It is cleared when the property ends,** however it ends. A property put
  back up starts with the switch off.
- **It costs nothing and has no days.** It runs until an admin switches it
  off or the property ends.

## A plan an agent pays for

- **Plans are made where every featured plan is made:** Plans in the ⋮
  of the left panel, on Real estate and on Listings. A new plan is For
  Properties.
- **A property plan has days.** It never renews by the month.
- **Who can buy:** an agent, for a property they posted from the business dashboard,
  while they still look after that listing. The button is "Feature this
  property" on the property's card in the business dashboard.
- **Somebody who posted through the Post a property form cannot buy a spot.**
  A payment needs an account and a listing the account looks after, and the
  form has neither. An admin can feature theirs for free.
- **Only a property that is up,** and only while the Real estate page is not
  switched off.
- **One spot at a time.** A property that has one says "Featured now", and
  its window reads "This property is already featured. It comes first until
  its spot or the property ends."
- **The spot starts when the payment lands** and runs for the plan's days.
- **It ends with the property if that comes first.** A property that is sold,
  taken down or out of days stops leading at once. Nothing is refunded.
- **A property kept up longer keeps the days that were paid for.** The server
  fits every spot to its property again once a minute.
- **The spot is lost with the listing.** If the agent stops looking after the
  listing, the property stops leading.

## The top of one neighbourhood

- **A property plan may name one neighbourhood** in Top of, and then says how
  many spots it sells. Left at "The whole Real estate page", it sells the top
  of the page.
- **Only a neighbourhood.** Any other category answers "A property plan can
  only sell the top of one of the site's neighbourhoods."
- **Where the spot shows:** wherever the list is narrowed to that
  neighbourhood. That is the neighbourhood's own page, and the Real estate
  page with that neighbourhood picked in Filters.
- **It does not lead the plain Real estate page.** That is what the cheaper
  price buys less of.
- **Only a property in that neighbourhood can buy it.** Another answers "This
  property is not in Leslieville, so it cannot buy the top of that page."
- **The last spot is held for whoever started paying first.** A second buyer
  is told "Every featured spot on Leslieville is taken. Try again once one
  ends." A payment that was started holds its spot for 24 hours.
- **The plan's row says how many are taken,** "0 of 2", and the agent's
  window says how many are left.
- **A property moved to another neighbourhood stops leading.** Its spot shows
  as ended, with the reason.

## Featured properties

Admin → Real estate, in the ⋮ after the Properties tabs. Its number counts the spots
running now.

- **Columns:** Property, Plan and Ends. An admin's spot reads "Free, from an
  admin".
- **Filter, Show:** "Running now" or "Ended ones too".
- **Running means a visitor sees it.** The row uses the same rule the public
  page does, so a spot whose agent lost the listing is not called running.
- **The spot on the right** shows the property, the plan, what was paid, when
  it ends and where it shows. Its Property line opens the property.
- **An ended spot says when and why:** "An admin ended it", "Its days ran
  out", "Its property ended", "Its agent no longer looks after the listing",
  or "The property is no longer in Leslieville".
- **End the spot** asks first. It switches an admin's spot off, or ends a
  paid one with no refund.
- **A paid spot also shows on the open property's Featured line,** as the
  plan's name and its last day.

## The other places a property's spot shows

- **Admin → Listings → Featured listings** lists a property's paid spot beside
  listings', events' and deals', marked Property. "Open the property" in its
  menu opens the property. End the spot there does the same.
- **The business dashboard** marks the agent's property "Featured now".

## Deleting

- **A property with a payment still open cannot be deleted.** The answer is
  "A featured checkout is still open."
- **An expired payment is cleared first,** and a paid spot goes with its
  property.

## Where it lives

- `drizzle/0181_cms_real_estate_saves_alerts_featured.sql`: the switch on a
  property, and plans, payments and spots that may be for a property.
- `src/server/directory/featured.ts`: plans, payments, the rule the public
  lists read (`propertyIsFeatured`), the neighbourhood's spots and the
  once-a-minute fit.
- `src/server/real-estate/featured-properties.ts`: the admin's switch, the
  row, and End the spot.
- `src/server/real-estate/public.ts` and `public-filters.ts`: featured first,
  and the tag.
- `src/lib/api/real-estate/featured.ts` and
  `src/lib/api/directory/featured.ts`: the doors.
- `src/components/real-estate/real-estate-dashboard/sections/featured-properties-section.tsx`:
  the row. `src/components/directory/listings-dashboard/featured-plans.tsx`
  is the plan's window.
- **Tests:** `src/server/real-estate/featured-properties.test.ts`.

## Trying it

On the local Eat Drink Toronto, "Brick semi on Shaw Street" is featured by an
admin and "Three bedroom on Palmerston" has a paid spot. The spot was made
with a made-up payment, so no money moved. Two plans are on sale.

1. Open http://eat-drink-toronto.localhost:3015/real-estate. The two lead,
   each with a Featured tag.
2. Open http://localhost:3015/admin/real-estate?section=featured and click a
   row.
3. Open http://localhost:3015/my/business/properties and click "Feature this property"
   on "Semi on Jones Avenue". Do not click a plan: that starts a payment.
4. Open http://localhost:3015/admin/listings?section=placements for the paid
   spot marked Property.
