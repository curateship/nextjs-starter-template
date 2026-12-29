# Promotions

Each site can list deals, like "Two-for-one pasta Tuesdays" at 43 Down. An
admin writes them in Admin → Promotions. Visitors see them on the Deals page at
`/deals`, and each published deal has its own page at `/deals/<address>`.

## Rules Tyler set

- **Visitors see "Deals" at `/deals`; Admin says "Promotions".** Chosen on
  24 Sep 2026.
- **Every deal belongs to exactly one listing.** Chosen on 24 Sep 2026. A deal
  can't be saved without one, and the listing must be on the same site.
- **A deal with no end day never ends until someone ends it.** Chosen on
  24 Sep 2026. Its page says "No end date".
- **Deleting a listing deletes its deals.** Chosen on 24 Sep 2026, because a
  deal with no place means nothing. The database does it, so no code path can
  forget. The listing's delete warning says how many deals go with it first.
- **A deal at a draft listing stays off every public page** until the listing
  is published. Chosen on 24 Sep 2026. Its own page answers "not found" too.
- **Five deal types: money off, percent off, 2 for 1, free item and other.**
  Chosen on 24 Sep 2026. A type can be added later but never removed or
  renamed, because old deals store it.
- **Money off and percent off build their headline from a number**, "$5 off"
  from 5 and "20% off" from 20. The other three types have a typed headline of
  24 characters at most. Chosen on 24 Sep 2026.
- **A deal made before types existed shows "Deal"** until someone edits it,
  and saving it then needs a type, the same as a new deal. Chosen on
  24 Sep 2026.
- **A deal can run past midnight.** 10 PM to 2 AM is allowed, and 1 AM
  Saturday counts as Friday night. On the deal's last day that night still
  runs until it closes. Chosen on 24 Sep 2026.
- **A day can have two stretches of time**, the same as a listing's opening
  hours. Chosen on 24 Sep 2026.
- **"Same as the listing's hours"** is one button in the deal window. Chosen
  on 24 Sep 2026.
- **"On now" is only ever a card saying the deal is running this minute.**
  Chosen on 24 Sep 2026. The page was two groups, "Current deals" and
  "Starting soon", until the redesign on 1 Oct 2026 put every deal in one grid
  and moved that word onto the card.
- **Every owner deal and every owner change is reviewed.** Approving a new
  deal publishes it, and "End now" is the only thing that doesn't wait.
  Chosen on 25 Sep 2026.
- **No automatic sidebar link**, the same rule as Posts and Events. Add
  Promotions to the sidebar in Settings the way the Events link was added.
- **Following a listing needs a signed-in account**, so the email address is
  one the account already confirmed. Chosen on 9 Oct 2026.
- **A follower gets at most one email per listing per day, naming every new
  deal.** Chosen on 9 Oct 2026, so an owner posting ten deals at once sends one
  email, and the email may arrive up to an hour after publishing.
- **An owner's payment to feature a deal goes to the site's own Stripe keys**,
  the same account featured listings and events are paid into. Tyler, 6 Dec
  2026: "Site's own keys".
- **A deal plan has days.** Tyler, 6 Dec 2026: "Deal plans have days". A paid
  spot ends after those days or when the deal ends, whichever comes first, so
  a deal with no last day can still be featured.
- **A deal can be kept for the site's paying members.** Tyler picked it on
  13 Dec 2026 (directory task 50). Any paid plan counts.
- **The Members only tick is hidden while the site sells no paid plan.**
  Tyler, 14 Dec 2026: "Hide the tick".
- **The owner's form says what the tick does, in one line under it.** Tyler,
  14 Dec 2026: "One line under the tick". The line reads "Only paying members
  of this site will see the code. Everyone else sees Join to unlock."
- **The Pricing page lists the members-only deals under the plans**, through
  a place the shell adds for any app. Tyler, 14 Dec 2026: "Add a slot in the
  shell".

## What a deal holds

One row in the `promotions` table (`drizzle/0095_cms_promotions.sql`), each
thing in its own column: the site, the listing, title, address part,
description, cover photo, start day, end day (optional), code (optional),
small print, type, headline, draft or published, and the admin who wrote it.
The type and headline came in `drizzle/0096_cms_promotion_headline.sql`. The window shows
who wrote it and when. If that account is later deleted, the deal stays and
the window says "an account that is gone".

## Types and the headline

The headline is the few words a card shows in big type, so a visitor can
compare "20% off" and "Free dessert" without opening either deal. The site
never works out what a visitor saves.

| Type | Headline |
| --- | --- |
| Money off | Built from dollars and cents: 5 gives "$5 off", 5.50 gives "$5.50 off", 1000 gives "$1,000 off". Up to $99,999.99. |
| Percent off | Built from a whole number from 1 to 100: 20 gives "20% off". |
| 2 for 1 | Typed, up to 24 characters. |
| Free item | Typed, up to 24 characters. |
| Other | Typed, up to 24 characters. |

- **One rule for everyone.** `src/lib/promotions/deal-headline.ts` holds the
  types, the number check and the built words. The window, the server and the
  pages all use it.
- **The number is kept** in `amount`, so the window shows 20 again when the
  deal is reopened. The typed types have no number.
- **The database holds it together too.** A deal with a type always has a
  headline, and only money off and percent off have a number.
- **The window shows the headline before saving.** Under the boxes it says
  "Cards show 20% off" as soon as the number is readable.
- **A long headline wraps** inside the card and at the top of the deal page,
  breaking even a single long word, so it never makes the page wider than a
  phone.

## Days and the site's time zone

- **Days, not moments.** The start and end are plain days, stored the same way
  events store theirs. The site's time zone (Settings → Directory) says when a
  day starts and ends. The Days card names it, "Days on the site's calendar, in
  Eastern Time.", because an owner can't open Settings.
- **On through the whole end day.** A deal that ends on 12 Oct is on until
  midnight at the end of 12 Oct, site time, or until its last night closes if
  that night runs past midnight. `dealStage` in
  `src/lib/promotions/deal-times.ts` is the one rule for inside its days,
  starting soon and ended.
- **Gone once it's over, with no job.** The Deals page asks the database for
  deals whose end day is today or later, plus any whose end day was yesterday
  while that night is still running. The site's clock is worked out on every
  visit and is part of the page's cache key, so an answer from before the
  deal ended is never reused.

## Times of day

A deal can run only on some weekdays and at some hours, like "Mon to Fri, 4 to
6 PM". It is still one deal with one start day and one end day. The times only
say when, inside those days, it is on. They came in
`drizzle/0097_cms_promotion_times.sql`.

- **Shaped like a listing's opening hours.** Each weekday is off, or has a
  start and an end. The deal window uses the
  same day-by-day editor as the listing window
  (`src/components/shared/weekday-hours-fields.tsx`), including "Copy Monday
  to weekdays", which shows once Monday has both its times.
- **Every day off means all day, every day** of the deal's days. Every deal
  made before times existed is like that.
- **Past midnight.** An end at or before the start runs into the next morning
  and belongs to the night it started. The same start and end means 24 hours.
  A night never starts before the deal's first day.
- **"Same as the listing's hours"** fills every day from the listing's opening
  hours. It is off until a listing is picked, and
  says so if the listing has no hours. "All day, every day" empties them again.
- **A day switched on needs both times.** The save names the day, like "Give
  Thursday a start and an end time."
- **The window shows the words before saving**: "The page says: Mon to Fri,
  11 AM to 3 PM".
- **"On now" comes from the server.** After the page cache, the server reads
  the site's clock and writes each card's line: "On now · until 6 PM" while it
  runs, otherwise "Next: today at 4 PM", "Next: tomorrow at 4 PM", "Next: Sat
  at 4 PM" within the week, or "Next: Sat, Oct 10 at 4 PM" further out. A deal
  with no times just says "On now" inside its days. The visitor's own clock is
  never asked.
- **In words** the times group the days that share them: "Mon to Fri, 4 to
  6 PM", "Sat and Sun, 12 to 3 PM and 10 PM to midnight", "Every day, all
  day".
- The rules live in `src/lib/promotions/deal-times.ts`. The list's
  still-running-last-night check is the same rule written for the database, in
  `lastNightStillOn` in `src/server/promotions/public.ts`.

## The Deals page

The page is built like the directory's browse page and the Events page: a band
across the top holding the name and one search bar, then one underlined row
with the "when" tabs and the filter buttons, then one grid of cards. Tyler
asked for that shape on 1 Oct 2026, to a drawing, and drew the row and the
cards again on 25 Nov 2026.

- **The band** is `PublicHeroBand`, shared with the directory and the Events
  page, so a change to one reaches all three. It holds the breadcrumbs, "Deals",
  the line "Current offers from places on Eat Drink Toronto.", and the bar.
- **The bar asks one question in three parts**: words, a town or postal code, and
  how far. Enter searches from whichever box the visitor is in.
- **One grid, not two groups.** Featured deals come first (see "Featured
  deals" below). Then the deals inside their days, ending soonest first with
  no-end deals last, then the ones starting on a later day, soonest first. There are no "Current deals" and "Starting soon" headings any
  more; each card says where it stands itself.
- **Each card** has no frame: a photo with rounded corners, and the words
  under it. Top to bottom: the headline in small grey capitals, "2 FOR 1"; the
  deal's own name in the heading font; one grey line with the place, the
  neighbourhood, the category and the distance, like "43 Down · Financial
  District · Soup"; and one line saying when, the next time it opens and then
  its days, "Next: Tue, 11 AM · No end date". While a deal is running there is
  no "Next", so the line is its days alone: "Until Mon, Oct 5", "Today only",
  "No end date" or "Starts Thu, Oct 1 · until Wed, Oct 7".
- **Three across from a tablet up,** two on a small tablet, one on a phone. A
  row of cards has a little more room under it than beside it, because a card
  with no frame would otherwise run into the photo below.
- **The tag at the photo's top-left corner** says "Ending soon" when the last day is today or
  in the next two days, "Starting soon" before the first day, and "On now" for
  a deal running this minute. A deal that is none of those is left bare. Ending
  soon wins over on now, because a deal that is gone on Thursday is the one
  worth crossing town for today.
- **The cover photo, or the listing's own** when the deal has none. A card with
  no photo at all keeps the same grey box with a faint picture sign, so a row
  still lines its titles up.
- **24 cards a page**, with Previous and Next under them.

## Filters on the Deals page

What a visitor searches by is kept in the address, so a narrowed page can be
reloaded or sent: `?q=lunch`, `?category=pizza,west-end`, `?on=now`,
`?on=ending` or `?on=members`, and `?near=…&radius=…&area=…`. Everything keeps the other
filters and goes back to page 1. A mistyped address is ignored rather than
refused.

- **The typed words** match a deal's own name, its headline and the name of the
  place running it. The small print and the description are left out, because a
  match a visitor cannot see on the card reads as a wrong result.
- **Cuisine and Neighbourhood are buttons that drop down** (`DirectoryFilterBar`),
  drawn as plain words with an arrow at the end of the underlined row, in full
  contrast with their number once anything in them is ticked. Below 768px
  wide they sit on a plain line of their own under the row.
  The directory's browse page used the same buttons until 17 Oct 2026, when it
  moved to one Filters panel of chips; Deals kept the buttons. A group is a parent
  category and its children are the tick boxes, so nothing new is stored and a
  site that adds a third parent gets a third button. Each box carries how many
  live deals are behind it, and a box with none is left out. Two boxes ticked in
  one group means either of them; two groups means both.
- **Clear in a dropdown unticks every box in that group at once** and leaves
  the other group alone. It sits at the left of the dropdown's foot and only
  shows once something in the group is ticked.
- **The "when" tabs carry their numbers**, each in a light grey chip: Any
  time, On now and Ending soon, underlined tabs at the start of the row,
  each with how many deals it would show, counted with the typed words, the
  ticked boxes and the distance still applied. The list and the numbers are
  built from the one filter (`dealsNarrowedBy` in
  `src/server/promotions/public.ts`), so a tab can never promise deals the list
  will not show.
- **On now** keeps the deals running at this minute by their times and the
  site's clock, past midnight and 24-hour stretches included. The rule is
  written for the database (`runningAt` in `src/server/promotions/public.ts`)
  so paging and counts are right, and a test checks it against the cards' own
  "On now" at nine clock times.
- **Ending soon** keeps deals whose last day is within three days: today and
  the next two, which Tyler chose on 25 Sep 2026. A deal with no end day never
  counts.
- **Members** keeps the deals kept for paying members, and shows only while
  the site has some, or when the address asks for it. Its empty card says "No
  members-only deals". See "Members-only deals" below.
- **Near me** uses the same Near and Within picker as the directory and the
  Events page, and it lives in the band. It keeps deals whose listing's pin is
  within the distance, adds "1.9 km away" to each card's place line, and keeps
  the list in its usual order. A listing with no pin is left out, and the band
  says so under the bar.
- **Nothing matching** says what it was narrowed by, like "Nothing ending soon
  matching "lunch" in Italian.", with a "Clear all" button under it that drops
  the words, the boxes, the tab and the distance in one press.
- The home page's deals row carries its category into "See all deals".
- **A category page links to the rest of its deals.** It shows six deals, and
  when it has more, "All deals in Pub food" under them opens the Deals page
  with that box ticked. Six or fewer and there is no link.
- **A deal card's place line wraps** instead of running past the card when a
  place has a long name. The photo asks for a third of the screen's width from
  768px, which is where the grid goes three across.

## A deal's page

- The headline in big type at the top, then the title, the listing with a
  link to its page, the days, the times in words with "On now" or when it's
  next on, the description, the Show code button and the small print.
- **The code is never in the page.** A deal with a code shows a Show code
  button, and tapping it asks the server for the code, which then appears
  with a Copy button beside it. The code can't be found in the page source
  before the tap. "Views and Show code taps" below says what the tap counts.
  A code from Claim this deal has the same Copy button (`CopyCodeButton`). It
  reads "Copied" for two seconds, and a browser that refuses says to select
  the code and copy it by hand.
- **Directions** opens Google Maps at the listing's name and address, the same
  button an event's page has. With no address it sends the listing's name
  alone. An ended deal has no button.
- **An ended deal's page still opens.** It says "This deal has ended", with a
  "See deals on now" link to the Deals page under it, and has
  no Show code button, and the server refuses the code if somebody asks for it
  anyway. `shownCodeAt` in `src/server/promotions/deal-view.ts` is that one
  rule, read after the cache.
- **A deal that gives each visitor their own code** has no Show code button
  either, because its shared code is never shown.
- **A deal that hasn't started** says "Not on yet" under its days.
- **The listing is a link only while the Directory page is open to everyone.**
  Otherwise its name is plain text, the same rule as an event's place.
- A draft, a deal at a draft listing, another site's deal and an address
  that was never used all answer the same "not found" page.

## The on/off switch

The Deals page has its own row on the Pages screen (`src/routes/deals.page.ts`).
Switched off, `/deals` and every deal page answer "not found". Kept for
members, a signed-out visitor gets "not found" too. The endpoints check the
switch themselves, not only the page, because anyone can call an endpoint
directly.

## Admin → Promotions

Since 18 Nov 2026 the admin's deals are the Promotions row of the Listings
dashboard (`/admin/listings?section=promotions`), and the owners' queue is its
Deals from owners row (Tyler: "we have to move promotions in the new dashboard
too"). Both open from the ⋮ of the Listings header, since 21 Dec 2026. `workspace/docs/listings-dashboard.md` describes the dashboard; what is
particular to deals is here. `/admin/promotions` and
`/admin/promotion-requests` forward to the rows.

- **The list:** search (title, listing name, address part and code), Select,
  a Status filter, sorting and paging. Each row shows one chip: Draft, or for
  a published deal Ended, "Listing is a draft" or "Listing is closed" when
  that keeps it off the Deals page, else Published. A deal an owner sent
  says "From the owner" under its title, and a featured one says "Featured".
- **New deal** is a dropdown with what a deal cannot exist without: its
  title, its listing, its type and the number or words of its headline. It
  starts today, as a draft, and opens on the right for everything else.
- **The deal on the right saves itself**, 700ms after the last change, in
  the cards an owner writes a deal in: the deal (title, address part,
  listing, cover photo, who wrote it), Ended early with Start it again when
  someone pressed End now, the headline, days, times, claims, the counter and
  who claimed it when it takes claims, and what the page says. Status and the
  Featured switch are in its ⋮, and the footer publishes or unpublishes it. A
  wrong box is red with the reason under it, and the save waits until it is
  put right. The address part saves by itself when its box is left, so one
  that is taken never stops the rest (`listings-dashboard.md`).
- **Duplicate** (the ⋮ or right-click) makes "Copy of …" as a draft at a free
  address, with the same listing, words, days, times and code. The copy is
  the admin's own: an owner who sent the original cannot change or end it,
  and it has not been ended.
- **Many at once:** ticked deals can be published, unpublished or deleted
  together. Deleting asks first and takes one request for the whole
  selection.
- A deal's address comes from its title unless one is typed. A title with no
  letters or numbers, like "🍝🍝", gives no address, so the save asks for one
  to be typed.

## Deals on a listing's page and its card

- **"Deals here"** sits in a listing page's wide column, above "What's on
  here", which Tyler chose on 25 Sep 2026. It shows up to three of the
  listing's live deals in the Deals page's order, each with its headline, its
  title as a link, and "On now · until 6 PM" or when it is next on. No live
  deal means no box and no heading.
- **The Deal tag** on a listing's card on the directory's browse page and its
  category pages shows the headline of the listing's newest deal that is on
  now, by published date. A deal that hasn't started doesn't tag the card, and
  the tag is gone once the deal is over.
- **Both are read after the page cache**, by the site's clock, and only while
  the visitor may see the Deals page. The tags for a whole page of cards are
  one query (`dealHeadlinesFor` in `src/server/promotions/public.ts`), never one
  per card; a test counts it.

## Deals on category pages and the home page

- **A category page** shows up to 6 of the newest live deals at listings filed
  directly under that category, above its listings and on its first page only,
  headed "Deals in <category>". A deal's category is always its listing's.
- **Only the category itself, never its children.** A category page's listings
  and events work the same way (`listingIdsInCategory` in
  `src/server/directory/public.ts` says so), and the task said to match events.
  The task file had assumed a parent page shows its children's; it does not.
- **A home page row of deals** is a fourth row kind, "Current deals", added in
  Settings → Public pages → Front page with a count and an optional category,
  like the events row. It shows the newest live deals as cards and "See all
  deals". `drizzle/0099_cms_front_page_deals_row.sql` widened the kind check.
- **Filled after the cache** by `fillFrontPageDeals` in
  `src/server/directory/front-page.ts`, by the site's clock, and only while the
  visitor may see the Deals page. A row with no live deal is dropped, never
  drawn empty.
- The read is `readNewestDeals` in `src/server/promotions/public.ts`, newest
  published first.

## Deals on the directory's map

The browse page at `/directory` can be drawn as a map. A pin whose listing has
a deal on gets its own marker, and the map can be narrowed to those places
alone.

- **The deal marker** is an indigo pin with a per-cent sign in it, in place of
  Google's red one. The card that opens when the pin is clicked shows the
  headline as its Deal tag, the same tag the grid's cards carry, and the pin's
  hover text is "43 Down, 20% off" so the deal is readable without opening the
  card.
- **"Deals only"** is a chip beside the Grid and Map switch, drawn only while
  the map is showing. It writes `?deals=only` into the address, so a map of
  tonight's deals downtown can be sent to somebody.
- **The chip keeps every other filter**, drops the page number, and is drawn
  only when this visitor may see deals at all. On a site that keeps its deals
  for members, a signed-out visitor gets no chip, and a hand-typed
  `?deals=only` draws the whole map rather than an error.
- **"A deal on" is the same rule as the Deal tag on a card**: published, at a
  published listing, started, and not over, by the site's clock. `dealIsOnAt`
  in `src/server/promotions/public.ts` is that rule, and the marker and the tag
  both read it, so a pin and its card can never disagree.
- **The switch narrows the map's own query**, not the pins it got back. The map
  draws at most 100 pins and says so when there are more; narrowing afterwards
  would cap first and filter second, so a site with 300 mappable listings would
  lose the deals that happen to sort past the hundredth. The condition is
  `listingHasDealOn` in `src/server/promotions/public.ts`, handed to
  `readDirectoryMap` because only that file may read the deals table.
- **A narrowed map with no pins says so in its own words**: "No place with a
  deal on is on this map. Switch Deals only off to see every listing here."
- **The marker's colours are written out, not read from the theme.** This app
  never asks Google for a dark map, so the tiles stay light whichever colour
  mode the site is in. A marker in a theme colour would go pale on a pale map
  the moment somebody switched to dark. `DEAL_MARKER_ICON` in
  `src/lib/directory/listing-map.ts` holds the drawing, and a test keeps the
  fixed colours there on purpose.
- **Nothing about this needs a Google Maps key to check.** No local site has
  one, so the markers and the narrowing are proven by the tests in
  `src/server/directory/public-map.test.ts` and
  `src/lib/directory/listing-map.test.ts`, and the chip and the empty wording
  are checked in a browser on a site with no map drawn.

## Report a problem on a deal

A deal's page ends with the same small "Report a problem" link as a listing
and an event, and it stays after the deal is over. The report lands in
Admin → Reported problems with Kind "Deal".

- **A deal's own reasons**: "The deal wasn't honoured", "It has ended", "Wrong
  details" and "Something else", which needs a line saying what.
- **No account.** Nothing on the deal changes; an admin reads the report and
  edits the deal by hand, from the report's "Edit the deal" button.
- **The limits are shared** with listing and event reports: one per deal per
  hour from a visitor, ten an hour from a visitor, fifty an hour for the site.
  The owner isn't told in this version, the same as listings.
- **Only a deal a visitor could read** can be reported: a draft or a deal at a
  draft listing is "no longer on this site", never "that is a draft". A closed
  Deals page takes no reports.
- Stored in `directory_listing_reports.promotion_id`
  (`drizzle/0100_cms_promotion_reports.sql`), with the database holding each
  kind to its own reasons. Deleting a deal deletes its reports.
  `workspace/docs/listing-problem-reports.md` covers the queue.

## Claiming a deal

An admin or an owner can switch on "Visitors claim it" in the deal's window
and give how many can claim it, like the first 50 people, or leave it empty
for no limit. An owner's switch is part of the deal they send, so it is
reviewed like the rest.

- **A name and an email, no account.** Checked by the same rules as an event
  sign-up. The deal page's box shows "30 of 50 left", "All claimed" once they
  are gone, and "Claims have closed" once the deal is over. A deal that hasn't
  started can already be claimed.
- **Everyone gets their own code**, like "K7QX-P2MD", eight letters and
  digits with none that are easy to misread. It is shown once on the page and
  sent by email with the deal and the listing's address. Each is unique across
  the site, and "Using a code at the counter" below is where it is used.
- **No shared code while claims are on.** The code in the deal's window is
  never shown, because a shared code can be screenshotted and passed round.
- **One live claim per email per deal.** Claiming again with the same email
  shows no code and sends it to that email again, so typing somebody else's
  email gets nobody their code. The page says so plainly.
- **The last place goes to exactly one person.** A claim locks the deal's row
  before counting, the same lock as event sign-ups. Proven on the local
  Postgres on 25 Sep 2026: 40 people claiming 1 place at once, 5 rounds, gave
  1 claim every round; the same code without the lock gave 1, 18, 40, 40 and
  23. The test database runs one transaction at a time, so it can't show this.
- **A failed email never undoes a claim.** The page says the code couldn't be
  emailed and asks the visitor to keep it from the screen.
- **Who claimed.** The admin's window lists each person's name, email, code
  and day, and can take a claim away, which frees the place so the same email
  can claim again. Taking one away asks first, naming the person, the same as
  taking somebody off an event's list. The owner's "Who claimed" on My listings is the same list,
  read-only, for their own deals only.
- **The claim cards follow the deal's boxes as they are now.** Switching
  claims on shows the counter and Who claimed at once, and a new limit shows
  as "4 claimed of 50" before the deal has saved.
- **Limits:** eight claims an hour from one internet address per site.
- The rules are `src/server/promotions/claims.ts`, the claims live in
  `promotion_claims` (`drizzle/0101_cms_promotion_claims.sql`), and the door
  is `src/lib/api/promotions/claims.ts`, listed in `open-endpoints.ts`.

## Using a code at the counter

A claimed deal has its own page, `/deals/code/K7QX-P2MD`, linked from the claim
email and from the deal page right after claiming. It is the code in big
characters, a QR beside it, and whether it has been used. At the counter the
owner points a phone camera at the QR, which opens that same page with a
**Mark used** button on it, or types the code into the counter box instead.

- **The link is the code and nothing else.** No deal address in it, so an admin
  renaming the deal never breaks a code that is already in somebody's inbox or
  on their screen. A code is therefore unique across the whole site, not just
  within its deal (`ux_promotion_claims_site_code`).
- **A code cannot be guessed.** Eight characters from 31 letters and digits is
  850 billion of them, and a wrong one costs one of thirty tries an hour from
  that internet address, while a real one clears the count. A counter working
  through a queue never meets the limit.
- **The QR is black on white in both colour modes.** A code drawn in theme
  colours goes pale in dark mode, which is exactly when a phone at a counter is
  dimmest. `src/components/shared/qr-code.tsx` writes the two colours out, the
  same deliberate exception the map's deal marker takes.
- **Anybody holding the code may open the page**, which is the point: the
  person who claimed has no account. It shows their name, their code and the
  used time, never their email, and it is marked noindex.
- **Only the listing's owner or a site admin sees Mark used**, and the door
  checks that again for itself rather than trusting the page. An admin works on
  the site they are in; an owner only on their own deal, through
  `ownersDealSite`.
- **Used is written once.** Two phones marking the same code at the same moment
  both run the same conditional write, and only the one that finds the time
  still empty changes anything, so the second is told when the first used it
  rather than overwriting it.
- **Already used is the whole feature.** A screenshot of a used code says
  "Already used" with the time, so "one per customer" holds.
- **No camera code in the browser.** The phone's own camera app opens the link,
  which works on every phone, and a typed code always works as well. The
  counter box takes the code as printed, in lower case, without its dash, or
  the whole link pasted in; `readScannedCode` in
  `src/lib/promotions/claim-code.ts` is that one reader, and the event tickets
  in events task 30 can use it rather than writing a second one. Something
  that can't be a code is marked under the box, "A code is eight characters,
  like K7QX-P2MD.", with the cursor in it, and the server is never asked.
- **The counter box belongs to one deal.** A real code for a different deal is
  refused by name instead of being marked used on the deal that happens to be
  open, the same rule the old app's door screen had for events.
- **Where it is.** The owner's is "At the counter" on each deal in My listings,
  which also holds "Who claimed"; the admin's is the same box in the deal's
  window in Admin → Promotions. Both say how many are claimed and how many of
  those are used: "Free coffee with any cake. 3 of 5 codes claimed, 1 used."
  With no limit it is "3 codes claimed, 1 used." The box a code is typed in is
  the card "Check a code", inside the owner's "At the counter" window.
- **A used claim is never taken away.** Freeing the place would let that email
  claim a second code, so the bin is off with the reason on it, and the
  database holds the rule too
  (`promotion_claims_used_not_cancelled_check`).
- **A deal that has ended still reads at the counter**, and the screen says it
  has ended rather than refusing: the owner decides whether to honour it.
- The times live on `promotion_claims.used_at` and `used_by_user_id`
  (`drizzle/0110_cms_promotion_claim_used.sql`); the rules are the counter
  section of `src/server/promotions/claims.ts`, and the doors are in
  `src/lib/api/promotions/claims.ts`, with the public one listed in
  `open-endpoints.ts`.

## Views and Show code taps

Each deal has two numbers: how many people opened its page, and how many of
them tapped Show code. The owner sees both under each of their deals on My
listings, as "300 views all time · 45 tapped Show code". It says "all time"
because an event beside it counts its last 30 days. Admin → Promotions has a Views
column and a Show code column, and both sort the whole list biggest first.

- **One person counts once per deal per day, for each number.** Reloading the
  page all afternoon is one view, and tapping Show code five times is one tap.
  The next day the same person counts again.
- **A person is the traffic counter's own daily fingerprint**: a hash of that
  day's secret salt, the internet address and the browser. It is the same rule
  the Traffic screen uses for unique visitors, so nothing new identifies
  anybody. The fingerprints are deleted once their day is over; only the day's
  two numbers stay.
- **Left out the same way the Traffic screen leaves them out**: bots by their
  browser name, pages a browser loads ahead of time without being asked, and
  admins, including an admin viewing the site as a member. One person can be
  counted at most 240 times in ten minutes across every deal, so a script
  cannot run the numbers up.
- **Not the Traffic screen's figure.** Listing and event views on their screens
  add one for every page load. These count people once a day, so a deal's 300
  views and its page's figure on the Traffic screen can differ. That is on
  purpose: the task asked for one count per person per day.
- **Days are UTC days**, the traffic counter's own, because the salt changes at
  UTC midnight. Toronto's evening falls on the next UTC day.
- **Over all time.** The numbers are every day added up, ended deals included,
  so an owner can see how a past deal did before running it again.
- **No code, no tap number.** A deal with no code, or one that gives each
  visitor their own, has no Show code button. My listings shows its views
  alone, and the admin column says "No code". A deal that had a code and taps
  before the code was removed keeps showing those taps.
- **The owner sees only their own deals' numbers**, because the numbers come
  with the owner's own deals and no others (`ownerDealsFor`).
- **Not proof anybody used the deal.** Tapping Show code means somebody looked
  at the code. "Using a code at the counter" above is the proof of use.
- Stored in `promotion_daily_counts` and `promotion_count_visitors`
  (`drizzle/0123_cms_promotion_counts.sql`); the rules are
  `src/server/promotions/counts.ts`, and the two doors are `countDealViewFn`
  and `showDealCodeFn` in `src/lib/api/promotions/public.ts`, listed in
  `open-endpoints.ts`. Deleting a deal deletes its numbers.

## Following a listing for its deals

A listing's page has a "Follow for deals" button under its name. A follower
gets an email when that listing publishes a new deal.

- **It needs an account.** Signed out, the button takes the visitor to sign in
  and back, and follows the listing for them when they land
  ("Finishing after signing in" in `directory-saves-featured-outreach.md`).
  The email goes to the account's own address, read when the email
  is sent, so a changed address is used straight away.
- **The button is right after a reload.** Whether this person follows is read
  with the listing's page, after the page's cache. It says "Following" once on,
  and tapping it again unfollows.
- **Only while the Deals page is open to this visitor.** No deals, no button.
  A draft listing can't be followed.
- **One email per listing per day, naming every new deal.** The email waits
  until the listing's newest unsent deal is an hour old, so deals posted in
  one sitting land in one email. Once a follower has had an email about a
  listing today, by the site's own calendar, anything published later waits for
  the next day's email. Deals posted less than an hour apart are one email; a
  deal posted at 9 AM and another at 5 PM are two emails on two days.
- **Only deals published after the follow.** Deals already up when somebody
  follows are never sent.
- **A deal that is gone before its email** (ended, unpublished, deleted, or at
  a listing taken back to draft) is left out. If none are left, nothing is
  sent and the day is not used up.
- **Nothing while the Deals page is switched off.** The deals wait, and go once
  it is back on if they are still running.
- **What the email says.** "2 new deals at Ramen Ya" or "New deal at Ramen Ya:
  20% off", then one line per deal with its headline, title, days and address,
  and a button to the deal, or to the listing's page when there are several.
  When the directory is closed to visitors the button goes to the Deals page.
- **One-tap unfollow, no sign-in.** Every email ends with "Stop following Ramen
  Ya" and carries the headers that make an inbox's own Unsubscribe button work.
  The link is signed with the site's secret, so it can only ever end the one
  follow it was made for. Following again makes a new follow, and an old
  email's link does not end it.
- **A failed send is tried again** after ten minutes, and is never sent twice:
  each follow is claimed before its email goes.
- **Sent by the background loop**, which asks at most once a minute. Locally
  that is the dev server's own loop; deployed it is the worker.
- Stored in `listing_follows` (`drizzle/0124_cms_listing_follows.sql`). The
  rules are `src/server/promotions/follows.ts`, the email is
  `src/server/promotions/follow-mail.ts`, the door is
  `src/lib/api/promotions/follows.ts`, the unfollow link is
  `src/routes/api/listing-unfollow.ts`, and the button is
  `src/components/promotions/public/follow-button.tsx`. Deleting the listing or
  the account deletes the follow.

## Owners post, change and end deals

A listing's owner has a "Deals at <listing>" card on My listings, under their
events. They write a deal in the same boxes the admin's window has, less the
listing, the address part and the status.

- **The listing comes from the owner's approved claim**, never from the form.
  An id from somebody else's claim is simply not found.
- **A refused send says which box.** Every wrong box is red with its reason
  under it, and the cursor goes to the first from the top, a day missing one
  of its times included. No error message pops up as well. The admin's record
  reads the same reasons (`src/lib/promotions/deal-problems.ts`).
- **Everything waits in one queue**, the Listings dashboard's Deals from
  owners row, whose pill counts what is waiting and whose waiting requests
  are in the Needs you block. It opens on the waiting ones; its Filter also
  shows Approved, Rejected or All. Each row says how long it has waited,
  amber from three days, and whether it is a new deal or a change. Approving
  is one at a time, so nothing is published in bulk unread. Ticked requests
  can only be rejected together, each owner getting the email.
- **Approving a new deal publishes it** at the owner's listing and remembers
  the owner (`promotions.owner_user_id`). Approving a change swaps the new
  wording into the live deal and leaves its address, status and listing alone.
  The live deal stays exactly as it was while a change waits.
- **The queue shows a change side by side**: only the lines that differ, the
  live wording beside the new, and one sentence naming what stays.
- **One change waits at a time.** A second one is refused until the first has
  been read, and Change is left off while one waits. The row says "Change
  waiting for approval".
- **Withdraw** takes back a deal the admin has not answered, and **Withdraw
  change** takes back a change to a live one. Both ask first, naming the deal.
  Withdrawing a change leaves the live deal as it is. If the admin answered
  first, the owner is told and the card shows the answer.
- **Fix** on a deal that was not approved opens the same window, filled in
  with what was sent and with the admin's note still on the row. Sending it
  puts the same deal back in the queue, as Fix does for a job
  (`jobs.md`), so no refused copy stays behind. It counts as
  sent now, for its place in the queue and for the twenty an hour. A change to
  a live deal that was turned down has no Fix: Change starts it again.
- **"End now"** asks first, then the deal is off every public list at once and
  its page says "This deal has ended". A waiting change is closed with a note.
  The admin's window says the deal was ended early and has "Start it again".
- **The owner sees only their own.** Each row says "Waiting for approval",
  "Approved" with a link, "Not approved" with the admin's note, or "Ended". A
  new owner of the listing sees none of the old owner's deals.
- **Refusals are sentences**: another person's listing, the Deals page
  switched off, an end day that has been, a photo that is not the owner's own
  upload, or more than 20 deals and changes in an hour.
- **Emails.** The admins are told something is waiting. The owner is told the
  decision, with the admin's note. A failed email never undoes the decision,
  and the admin's message says whether the owner was reached.
- The rules are `src/server/promotions/owner-requests.ts`, the requests live
  in `promotion_requests` (`drizzle/0098_cms_owner_promotions.sql`), and the
  owner's and admin's windows share their cards through
  `src/components/promotions/deal-fields.tsx`.

## Featured deals

A featured deal sits at the top of the Deals page with the same "Featured"
badge as a featured listing. A new restaurant can pay to put its opening-week
deal above the rest. Only the Deals page pins or marks it; a category page,
the home page row and a listing's "Deals here" sort and draw it like any
other deal.

- **The admin's switch:** "Featured" in the deal's ⋮ in Admin → Promotions,
  under Status. It is free and works on any deal, an owner's too. The row
  says "Featured" under the title while either kind of spot is on.
- **The owner's button:** each of an owner's approved, live deals on My
  listings has "Feature this deal", beside Change and End now, while the site
  sells a plan for deals. It opens the
  site's deal plans, and a plan goes straight to Stripe's checkout, the same
  checkout a listing's spot uses. It says "Featured now" once the deal is
  featured by either kind of spot. Instead of plans it says why not when the
  deal is back to draft, its listing is not on the site, the deal is over, or
  the Deals page is switched off.
- **Only the owner's own deal.** The deal must be one the owner sent and an
  admin approved (`promotions.owner_user_id`), at a listing they still look
  after. An admin's own deal, another owner's, and the old owner's after a
  listing changes hands are refused with "That deal is not one you sent." A
  paid spot stops counting the moment the owner stops looking after the
  listing.
- **The plans:** they are in General of the ⋮ on the Listings dashboard's
  left page, with "Deals" in a plan's For choice. A deal plan has a price and days, never renews,
  has no category and no priority. The owner reads it as "30 days from today,
  or until the deal ends", because the days start at payment even for a deal
  that starts next week. A deal that has not started is on the Deals page
  already, as "Starting soon", so those days still show it on top.
- **When the spot ends:** after its paid days, or when the deal ends, whichever
  comes first. The deal ends at midnight after its last day by the site's
  clock, later when that night's stretch runs past midnight, or the moment
  someone presses End now. The spot keeps the end its days alone give
  (`paid_ends_at`), and every save that can move the deal's end works the
  spot's end out again: the admin's edit, an owner's approved change, End now
  and Start it again. So a deal whose last day moves later, or that an admin
  starts again, gets back the days that were paid for, and never more.
- **End now** tells the owner first that a featured deal stops being featured
  too, and that a paid spot is not refunded. The placements table then shows
  the spot as ended.
- **Featured first on every page of the list.** The Deals page's order puts
  every featured deal ahead of the rest, then keeps its usual order inside
  each group. Filters and the distance narrow both groups the same way.
- **The placements table** lists deal spots beside listing and event ones,
  marked "Deal", and its search finds a deal's title. "Open the deal" opens it
  in Admin → Promotions. Revoking a spot takes the badge off at once.
- **Deleting.** Deleting a deal while its owner is partway through paying is
  refused until the checkout finishes or expires, the same as an event. A
  paid spot goes with the deal. Deleting a listing settles its deals'
  checkouts too, and its warning counts their open checkouts and paid spots.
- **Not built:** a reminder email before a deal's spot ends, which a listing's
  spot sends.
- **Not checked with real money.** The payment is covered by tests with a
  stand-in for Stripe. No real Stripe payment has been run, for a deal or for
  an event.
- **Where it lives:** `drizzle/0168_cms_featured_deals.sql` adds `featured` to
  `promotions`, "deal" to the plans' kinds, `promotion_id` to the checkouts
  and placements (exactly one of listing, event or deal) and `paid_ends_at`
  to the placements. It comes after `0167_cms_featured_monthly.sql`, and live
  needs both, in that order. The rules are in
  `src/server/directory/featured.ts` (`dealIsFeatured`,
  `dealFeaturedPurchaseState`, `createDealFeaturedCheckout`,
  `fitDealSpotsToDeal`), the owner's button is the shared
  `src/components/directory/featured-plans-popover.tsx`, and
  `src/server/promotions/featured-deals.test.ts` covers it.

## Members-only deals

A deal can be kept for the site's paying members. They see it as any other
deal. Everyone else sees the deal, its "Members only" tag, and "Join to
unlock" where Show code would be. The button opens the Pricing page.

- **Who is a member.** An account on this site with a live paid plan. Any
  paid plan counts. An account belongs to the site it was made on (see the
  repo's `docs/shell/security.md`), so a member of another site is not a
  member here. A plan that lapsed, was cancelled or is paused stops counting
  at once, because the question is asked on every tap. Admins count too:
  they see every code in Admin → Promotions anyway.
- **"Members" here means paying.** The Pages screen's "kept for members"
  means signed in, which is a different thing. The screens say "paying
  members" wherever the two could be mixed up.
- **The tick.** "Members only" is its own card in the admin's deal window and
  in the owner's window on My listings, under Claims. It shows only while the
  site sells a paid plan: payments on and a public plan with a price. A deal
  already kept for members keeps the card after payments go off, so it can be
  opened up again. The server refuses the tick while nothing is sold, on a
  new deal, on an edit that switches it on, and on an owner's request, both
  when it is sent and when it is approved; saving a deal that is already
  members-only is never refused.
- **An owner's tick is reviewed** with the rest of the deal, the same as every
  owner change. The request's side-by-side view has a "Members only" line.
- **The code and claims.** The page never carries the code. Show code asks
  the server, which checks membership after the cache, so one member's answer
  is never served to anyone else. A non-member who calls the door directly
  gets no code. A members-only deal that takes claims shows "Join to unlock"
  in its claim box to anyone else, and the server refuses their claim.
- **The Deals page's Members tab** sits after Any time, On now and Ending
  soon, at `/deals?on=members`. It shows only while the site has
  members-only deals on, or when the address asks for it.
- **The home page's deals row** has a "Members only" tick. With it on, the row
  shows only members-only deals and its Browse deals button opens the Members
  tab. The row hides itself while there are none.
- **The Pricing page** shows up to six members-only deals running now, under
  the plans, while the site sells a paid plan. It is the shell's
  `pages.pricingSection` place, filled in `src/app/options.ts`.
- **A follower's email** adds "Members only." to the line of any deal kept for
  members.
- **The members' email.** When the site publishes members-only deals, its
  paying members get one email naming every new one. It waits for an hour of
  quiet and goes at most once a day per site, the same two rules as a
  follower's email. It goes to every account on this site with a confirmed
  email and a live paid plan. Admins have no site, so they never get it. The
  stop link at its foot stops that member's emails from this site; the deals
  stay open to them. Each deal is stamped before the email goes, so two
  passes never send it twice, and a send that fails for one member is not
  tried again, because trying again would send everyone else a second copy.

## Where the code is

- `src/server/promotions/schema.ts` is the table. `promotions.ts` is the admin's
  reads and writes. `public.ts` is every public read.
- **Every public read goes through `listedDealsOnSite`** in `public.ts`:
  published, on this site, at a published listing.
  `src/server/promotions/private.test.ts` fails when a new export in
  `public.ts` isn't proven to leave out drafts and deals at draft listings, or
  when a file not on its list reads the table. Besides these three, the list
  has the reports queue, claims, the owners' requests, the Listings
  dashboard's counts, and `src/server/directory/featured.ts`, which hands the
  Deals page its featured order as one condition the way `listingHasDealOn`
  is handed to the map.
- `src/lib/api/promotions/` holds the doors. The public ones are listed in
  `src/app/open-endpoints.ts` with the reason they need no sign-in.
- **The longest each text box may be lives in
  `src/lib/promotions/deal-limits.ts`**, not in the server's files. The doors
  check input against those numbers outside the handler, and that part runs in
  the browser. A door that imports anything from `src/server/promotions/` for
  use outside a handler pulls the password library into the page, and every
  page of the site stops working.
- **The directory's map reads deals through one condition.**
  `listingHasDealOn` in `public.ts` returns an `exists` on the deals table that
  `readDirectoryMap` in `src/server/directory/public.ts` adds to its own query.
  The condition is built in `public.ts` and handed over rather than written
  where it is used, because `private.test.ts` keeps the table readable from
  that one file.
- **The Deals page's own parts** are `src/components/promotions/public/`:
  `deals-hero.tsx` is the band, `deal-filters.tsx` the "when" tabs, and
  `deal-grid.tsx` the card, which the home page's deals row and a category
  page's deals draw too. Those two ask for less, so the category, the
  neighbourhood and the tag are missing rather than empty, and the card leaves
  out whatever it was not given.
- **The place's category and neighbourhood come from the directory's own
  reader** (`categoryForCards` in `src/server/directory/public.ts`), so a deal
  card and a listing card can never file the same place under two different
  categories.
- **The email to followers reads deals through the one filter too**:
  `dealsPublishedSince` in `public.ts`, so a draft or a deal at a draft listing
  is never sent. The members' email reads its deals through `dealsForMembers`
  in the same file.
- **Members-only deals:** `src/server/promotions/members.ts` says who is a
  member and whether the site sells a membership. `member-deal-mail.ts` is the
  members' email, its stop link (`/api/member-deal-mail-stop`) and its job,
  registered in `src/app/server-options.ts`. The tag and Join to unlock are
  `src/components/promotions/public/members-only.tsx`; the Pricing page's list
  is `pricing-member-deals.tsx`.
- `src/routes/deals.tsx`, `src/routes/deals_.$slug.tsx` and
  `src/routes/deals_.code.$code.tsx` are the public pages;
  the admin's rows are
  `src/components/directory/listings-dashboard/sections/promotions-section.tsx`
  and `deal-requests-section.tsx`. `deal-fields.tsx` and `counter-panel.tsx`
  draw the same cards for the owner's window and, as panel cards inside
  `DealCardsAsPanels`, for the admin's right panel.

## Not built yet

Deals in the site's own search box, the sitemap and the feed (08). The Deals
page's own search box is built; this is about finding a deal from anywhere
else. The task files are in `workspace/tasks/promotions/`.
