# Real estate

A site can list properties for sale and for rent. Visitors read them at
`/real-estate`. An admin makes and looks after them in Admin → Real estate,
which `real-estate-dashboard.md` covers. Task real-estate/01, started 22 Dec
2026.

**Built so far (Parts 1 to 8 and 10 to 43):** the property itself, rental
details, the site's own property fields, floor plans, the video tour, sold and
rented, the reminder a week before the end with its Keep it up link, buildings
with units, posting by agents, owners and landlords with what they pay,
finding a property, and what sits on a property's page.
`real-estate-posting.md` covers who posts and what they pay.
`real-estate-finding.md` covers the search box, filters, order, map,
neighbourhoods, a hidden address, Recently sold and Typical prices.
`real-estate-property-page.md` covers what's nearby, similar properties,
Recently viewed, the payment estimate, Compare, price drops and Report a
problem.

`real-estate-enquiries.md` covers asking about a property, open houses,
viewing times, applying to rent and how long each is kept.
`real-estate-saves-and-alerts.md` covers saving a property, "Email me new
ones" and the one real estate email a day. `real-estate-featured.md` covers
featured properties, free from an admin or paid for by an agent.

## Tyler's rules (22 Dec 2026)

- **What it is called:** "Real estate". Admin → Real estate is at
  `/admin/real-estate`, the public page is at `/real-estate`, and one record is
  a property.
- **On or off on a site to start with:** "Off to start with". A site has no
  Real estate page and no Post a property page until its admin switches each
  one on in Admin → Pages, under System pages. Jobs, Deals and Events start
  on. "Switched on per site" below says what the switch reaches.
- **What a visitor sees first:** "Two tabs, For sale first".
- **How long a property stays up:** "90 days sale, 30 rent".
- **Must a price show:** "Yes, always".
- **The site's own property fields as filters:** "Yes, a tick per field". A
  yes or no field and a choice field each have a **Use as a filter** tick in
  Admin → Real estate → Custom fields, and a ticked one joins the Filters
  panel on the Real estate page (`real-estate-finding.md`).
- **Approval:** an admin approves every property and every change somebody
  else sends.
- **A waiting property is answered as it was sent.** The admin approves it,
  turns it down or deletes it, and does not edit it. Tyler's go on the mock
  decided this, as it did for jobs.
- **No automatic left menu link**, his rule for posts, events, deals and jobs.

## Switched on per site

- **Where the switch is:** Admin → Pages, under System pages. Click "Real
  estate", then set "Who can see it" to Everyone or Members only. "Post a
  property" is a second switch on the same list.
- **A site nobody has set:** both pages are switched off. Jobs, Deals, Events
  and every other page start on.
- **While the Real estate page is off:** the page and every property's page
  answer not-found, and so do the sold, typical prices, compare and
  neighbourhood pages. The site's search, sitemap, feed and open house
  calendar hold no properties, and the emails about new matches and saved
  properties wait until the page is back.
- **Emails that still go while it is off:** the reminder a week before a
  property ends, with its Keep it up link, and the emails about an admin's
  decision or a payment. A property's days keep counting while the page is
  off.
- **Agents while it is off:** the business dashboard says "<site> has its Real estate
  page switched off, so properties cannot be added here", and a featured spot
  cannot be bought.
- **Admin → Real estate while it is off:** it works as usual, so an admin can
  add properties first and switch the page on when the site is ready.
- **The dashboard says the page is off.** The first row under Needs you reads
  "Real estate page, Switched off", and clicking the row opens the page's
  switch in Admin → Pages.
- **The form needs both:** Post a property opens only while its own page and
  the Real estate page are both on.
- **A copied site** keeps the switches of the site it was copied from, as it
  keeps the rest of that site's settings.
- **How it is built:** `startsOff: true` in `src/routes/real-estate.page.ts`
  and `src/routes/post-a-property.page.ts`. The option is the shell's, and
  the repo's `docs/shell/shell-and-apps.md` describes it under "A page that
  starts switched off". `src/server/real-estate/page-starts-off.test.ts`
  holds the tests.

## What a property holds

- **For sale or for rent,** and a price in dollars: the asking price, or the
  rent for one month.
- **Title, kind, bedrooms, bathrooms and size** in square feet. Bedrooms and
  bathrooms may be empty for land or a shop. Bathrooms count in halves, such
  as 2.5. No bedrooms reads "Studio".
- **Where it is:** a street address and a unit, which are the property's own.
  The map pin is looked up from the address each time the address is saved.
- **Who listed it:** one of the site's listings, or a typed name. A listing
  shows its name and photo as they are today.
- **The email enquiries go to.** No visitor ever sees it, and it never leaves
  the server on a public page. It starts as the address of the admin who made
  the property.
- **A write-up** in plain text. A blank line starts a new paragraph.
- **Photos:** a featured photo and up to 30 more, in an order that drags.
- **Floor plans:** up to 6 pictures, under the photos. The media library takes
  pictures only, so the row says "Pictures only. Save the plan as a picture
  first."
- **A video tour:** one YouTube, TikTok or Instagram link. Any other link is
  refused in words.
- **A neighbourhood and "Hide the exact address"** (`real-estate-finding.md`).
- **The site's own fields,** such as "Year built" or "Parking". They are a list
  of their own, kept apart from the fields of listings, events and jobs. A
  whole number of four digits prints with no comma on every kind of page, so a
  year reads 1912. A count of 1,500 reads 1500 for the same reason, which Tyler
  accepted (29 Dec 2026). Five digits and up keep their comma.

## A rental's extra answers

- **What they are:** the day it is free, the lease in months or month to
  month, furnished or not, pets or not, and what the rent includes (heat,
  water, electricity, internet, parking).
- **Nothing is claimed that nobody said.** An answer nobody gave draws no line
  on the page.
- **"Free from" reads "Now"** once the day has come.
- **Month to month and a number of months are never both kept.**
- **"Take rental applications"** is one more of them, off to start with. On,
  the rental's page has Apply to rent (`real-estate-enquiries.md`).
- **A property for sale has none of them.** Changing a rental to a sale clears
  them, so none can show on its page.
- **There is no line for a damage or pet deposit.** Ontario allows neither.

## A price, always

- **Going up needs four things:** a title, a price, a street address and a
  working enquiry email. The server checks them on every publish and approval.
- **An active property cannot lose its price.** The save is refused with "An
  active property always shows a price. Change it, or take the property down."
- **A draft may be saved without one.**

## A building with units

- **Units:** a rental can hold up to 60 units, each with a name or number, a
  rent, bedrooms, bathrooms, size, the day it is free and a Rented tick.
- **The building's rent is its cheapest free unit,** written each time the
  units are saved. It reads "From $2,100 a month". With every unit rented it is
  the cheapest unit of all, so the building still has a price.
- **Its card says how many are free:** "3 units free" or "Fully rented".
- **Its own page lists every unit,** the rented ones marked Rented.
- **Only a rental has units.** A building cannot be changed to For sale while
  it has any, and its rent cannot be typed over.
- **Two units cannot share a name.**
- **A new unit starts with the last one's bedrooms, bathrooms and size.** Its
  name, rent, day and Rented tick start empty, with the cursor in the name.
- **A refused save names the unit and marks the box,** "Unit 204: Add the
  rent.", with the reason under it and the cursor in it.
- **Taking every unit away** makes it a single property again at the price it
  had.

## How a property goes up and ends

- **It goes up** when an admin publishes a draft or approves one that waits.
  Its days start then: 90 for a sale and 30 for a rental. One its poster pays
  for goes up when the payment arrives (`real-estate-posting.md`).
- **It ends by itself** when its days are up. A background step marks it
  "Ran out" once a minute, and public pages check the end time themselves, so
  nothing shows late in between.
- **Mark as sold or Mark as rented** ends it at once, with no review. A sale is
  always sold and a rental always rented.
- **"Show it as Sold on the site"** is a tick in that window, unticked to start
  with. Ticked, the page stays up saying "Sold Jan 4, 2027" and keeps its
  photos. Ontario asks agents for written consent to advertise a sale, which is
  why it is never ticked for anybody.
- **Take it down** ends it with nothing shown as sold.
- **An ended property's page stays at its address.** Without the tick it says
  "No longer available" and drops its photos, floor plans, video, units and
  street number. "48 Sample Ave, Toronto" reads "Sample Ave, Toronto".
- **No ended page shows a price,** a unit, a rent or a day anything is free,
  whatever it sold or rented for.
- **Post again** on an ended property makes a new draft with the same details,
  photos and units. The ended one stays as it is.
- **A change that was waiting** is closed when its property ends, with a note
  saying why.

## The reminder and Keep it up

- **Seven days before the end,** whoever posted the property gets one email. It
  says when the property comes off and has a Keep it up button. A property
  from the public form is reminded at its poster's own address.
- **A property its poster paid for costs its price again to keep up.** The
  page says the price, and the days are added when the payment arrives.
- **The button opens a page with one button.** An email scanner opens links,
  so the link alone changes nothing. The page is `/real-estate/keep`.
- **Clicking Keep it up adds the property's days once,** 90 or 30, to the end
  date it had. Nothing is lost by doing it early.
- **Each email's link works once.** The new end date gets a reminder and a
  link of its own.
- **It brings back a property whose days ran out,** while the new end date is
  still ahead. It never brings back one that was sold, rented or taken down.
- **A link nobody sent is refused.** It is signed with the property and its end
  date, and it works only on the property's own site.

## Where properties appear

- **The Real estate page,** `/real-estate`: two tabs with their counts, For
  sale first. For rent is `/real-estate?tab=rent`. Cards show the price, title,
  rooms, address and neighbourhood, newest first, 24 to a page, with a New tag
  for a property's first 7 days. A featured property comes first with a
  Featured tag (`real-estate-featured.md`). The search box, Filters and Sort
  by are in `real-estate-finding.md`, with every other place a property
  turns up.
- **A property's page,** `/real-estate/<address part>`: the featured photo,
  price, facts, write-up, Photos, Units, Floor plans, Video tour and a Listed
  by card. Save sits beside Compare on a property that is up
  (`real-estate-saves-and-alerts.md`). A click on a photo, the featured one
  too, or on a plan makes it bigger. The video starts when
  Play the tour is clicked.
- **Drafts, waiting properties and changes have no page.** Neither has one
  waiting for its payment or for its poster to confirm their email.
- **An agent's property shows the brokerage and the agent's title** under the
  listing's name, which Ontario asks for on an agent's ad.
- **Post a property** is a button on the Real estate page while the public
  form is on.
- **Both pages follow the Real estate page's switch** in Admin → Pages.
- **An old address stops forwarding when a new property takes it,** and for
  a property sent by somebody else that is when an admin approves it. Until
  then nobody has read it, so it takes nothing away.
- **A renamed property's old address forwards** (`old-addresses.md`). The
  address parts `sold`, `neighbourhood`, `prices`, `compare`, `keep` and
  `open-houses.ics`, `manage` and `paid` are kept for pages of Real estate, so
  no property can take one.

## Listings and properties

- **A listing marked permanently closed** ends its properties, and nothing new
  can be published under it.
- **Deleting a listing deletes its properties.** The warning counts them first.
- **Merging two listings** moves the merged one's properties to the one kept
  (`duplicate-listings.md`).
- **Copying a site** copies its kinds, its property fields and its Real
  estate settings, and no properties.
- **One site's properties never show on another,** in a list, a page, a count
  or a Keep it up link.

## Video players on the live site

The live site's security header lists which outside players a page may load.
It used to allow Stripe's only, which would have blocked every video tour, and
a note's Video block with it. `src/start.ts` now also allows the three players
the app can build: `youtube-nocookie.com`, `tiktok.com` and `instagram.com`.

## Where it lives

- `drizzle/0176_cms_real_estate.sql`: the four tables.
  `drizzle/0177_cms_real_estate_posting.sql` adds who posted a property and
  what they pay. `drizzle/0178_cms_real_estate_finding.sql` adds the
  neighbourhood and the hidden address.
  `drizzle/0179_cms_real_estate_property_page.sql` adds the price history, the
  estimate's rate and reports about a property.
  `drizzle/0181_cms_real_estate_saves_alerts_featured.sql` adds saved
  properties, alerts and featured properties.
- `src/server/real-estate/`: `real-estate.ts` (making, saving, publishing,
  ending, approving, deleting), `units.ts`, `kinds.ts`, `upkeep.ts` (the end of
  the days, the reminder and Keep it up), `public.ts` (what a visitor may read)
  and `real-estate-mail.ts`.
- `src/lib/real-estate/`: how a price, a fact and an address read
  (`real-estate-fields.ts`), and what a typed box is taken as
  (`real-estate-draft.ts`, `real-estate-input.ts`).
- `src/lib/api/real-estate/`: the doors. The public ones are listed with
  reasons in `src/app/open-endpoints.ts`.
- `src/routes/real-estate.tsx`, `real-estate_.$slug.tsx` and
  `real-estate_.keep.tsx`: the three public pages.
- **Names in the code:** files and tables say "real estate", because
  `property-rows.tsx` already uses "property" for a field's line.
- **Tests:** `src/server/real-estate/*.test.ts` and
  `src/lib/real-estate/real-estate-fields.test.ts`.

## Trying it

The local site Eat Drink Toronto holds sample properties. Their people are at
example.test, and each is marked as reminded already, so no reminder email is
ever sent for one.

1. Open http://eat-drink-toronto.localhost:3015/real-estate and click For rent.
2. Open http://eat-drink-toronto.localhost:3015/real-estate/quay-lofts for a
   building with units.
3. Open http://eat-drink-toronto.localhost:3015/real-estate/bungalow-in-the-junction
   for a sold property that is shown, and
   http://eat-drink-toronto.localhost:3015/real-estate/basement-studio-near-christie-pits
   for one that is not.
4. Open http://localhost:3015/admin/real-estate and click a property.
