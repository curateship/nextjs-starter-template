# The Listings dashboard

Everything about a site's listings sits on one three-panel dashboard at
`/admin/listings`. Tyler asked for it on 18 Nov 2026: "Cosolidate listings into one 3
panel dashboard. Match design pattern of the shell 1 to 1." What it shares with the
other seven dashboards, such as the left panel, the ⋮, saving and Needs you, is in
`shared-dashboards.md`. This file has what only Listings does.

- **Where the code is:** `src/components/directory/listings-dashboard/`. The
  frame is `listings-dashboard.tsx`, and each list has
  a file in `sections/`.
- **The address:** `src/lib/directory/listings-dashboard-search.ts`. Listings
  is the row with no `section`. The open record is `?open=`.
- **An unknown `section=` opens Listings** instead of crashing the page. An
  old bookmark such as `?section=needs-work` or a typo is swapped for the
  cleaned address before the page loads (`withoutUnknownSection`, run in the
  route's `beforeLoad`). The Events dashboard does the same.
- **The left panel's table:** `directory_listing_pages`, one row per site,
  from `drizzle/0155_cms_listing_pages.sql`. It is owed on live until the next
  deploy runs it.

## The lists

| List | Where it is | What it holds |
| --- | --- | --- |
| Listings | Left panel | Every listing, by status |
| Categories | Left panel | The category tree |
| Fields | Left panel | The site's own sections of fields |
| Invitations | Left panel | Unclaimed listings with an email, to invite their owners |
| Listing types | The left ⋮ | The kinds of place the site lists |
| Needs you | Listings' tabs | Everything that waits for the admin |
| Deals | Listings' tabs | The site's deals, each at one listing |
| Awards | Listings' tabs | The site's readers' choice awards |
| Saved lists | Listings' tabs | Visitors' saved lists |
| Featured listings | Listings' tabs | Featured spots of listings and deals |
| Submissions | Listings' tabs | Listings the public asked for |
| Claims | Listings' tabs | People asking to look after a listing |
| Owner changes | Listings' tabs | Changes owners asked for |
| Deals from owners | Listings' tabs | Deals and changes to deals owners sent |
| Reports | Listings' tabs | Problems visitors reported, on every kind of page |
| Questions from owners | Listings' tabs | What owners asked the admin, each with one answer |
| Duplicates | Listings' tabs | Pairs of listings that look like the same place |

- **Some names changed on 31 Dec 2026 and the addresses didn't.** Deals was
  Promotions (`section=promotions`), Featured listings was Placements
  (`section=placements`), and Invitations was Outreach (`section=outreach`). Awards
  reads `section=votes`.
- **Old addresses forward.** `/admin/listing-fields`, `listing-submissions`,
  `listing-claims`, `listing-reports`, `listing-saves`, `listing-outreach`,
  `/admin/categories`, `/admin/promotions` and `/admin/promotion-requests` each go
  to their list with the same search, filters and open record.
  `listing-claims?request=` goes to Owner changes. A link to one request shows every
  status, so one already answered is still in the list. The admin emails in
  `src/server/directory/notify.ts` link straight to the lists.

## Listings' tabs

- **Published, Needs you, Closed and Draft come first,** then the lists above. A site
  starts in that order, and a site that dragged its tabs keeps its own.
- **Six are tabs and the ⋮ has them all** (Tyler, 21 Dec 2026: "have 6 tabs shown and
  I want to be able to drag and drop the orders"). In a narrow list fewer than six
  fit.
- **Each has a count:** listings, what is waiting, every pair, every saved list, deal
  and award, and the featured spots running. On Listings, Published, Draft and Closed
  count the listings for the search and filters in view.
- **Listings stays picked on the left** for every tab.

## The left panel

- **The +** opens New listing.
- **The ⋮'s Settings tab** has the cover, Claims and a Plans toggle. Listing types is a row
  in the left panel.
- **Plans** holds the featured plans, then New plan (Tyler, 31 Dec 2026: "move plans into
  settings tab as a parent toggle"). Those on sale come first. A plan has a green dot on sale or a grey one off, and its price with its currency. One that sells
  a set number of spots also says "2 of 3", counting checkouts still open.
- **A plan opens in the same dropdown.** Its fields are under three toggles,
  Basics, What it sells and Price, and saving opens a folded one that holds a wrong box.
  Duplicate and Delete are icons in the footer, and a copy is not made until Create plan
  is clicked. A plan somebody has bought can't be deleted, and Delete says why. "For"
  (Listings, Events, Deals, Properties or People) is fixed once a plan is made. A plan for Properties
  has "Top of" with the whole Real estate page or one neighbourhood
  (`real-estate-featured.md`).
- **Claims** is one row, reading On or Off. It opens every field in the same box:
  whether a business can claim its listing, and the three texts it is shown. They save
  themselves as they are typed in, and when the box is closed. An empty text uses the wording the app comes with.
- **Old links still work:** `/admin/listing-featured` and `?section=plans` open the
  dashboard with the ⋮ open at Settings.

## The lists, one by one

- **What Select does:**
  - Listings: Set a category, Set a type, Publish, Unpublish and Delete.
  - Categories, Listing types, Fields and Saved lists: Delete.
  - Submissions, Claims, Owner changes and Deals from owners: Reject.
  - Reports: Mark fixed and Dismiss.
  - Featured listings: End the spots.
  - Invitations: Send invitations.
- **Approving stays one at a time.** Handing out several listings unread, or applying
  several people's edits unread, is what those lists exist to stop. Rejecting several
  at once is allowed, and each one still emails its person.
- **Listings** shows one status at a time behind its tabs (Tyler, 18 Nov 2026: "Add
  tabs to the listing in the header seperated by Published, Draft and Closed").
  - **A row starts with its main photo** (Tyler: "Add a thumbnail for the listing").
    The search also finds the street address and any category's name.
  - **Columns:** Views, Created and Updated. The days Views are counted over are
    picked in Filter: all time, 7 days, 30 days or a year.
  - **Filter:** Category, Type, People ("Nobody linked"), Needs work
    (`needs-work.md`) and Views.
- **Categories** fold by family. A top-level category with subcategories is a heading
  over itself and every category under it. Categories with no parent and no children
  sit last under "On their own". A click on a count opens Listings narrowed to that
  category.
- **Fields** lists the listing sections only. Events, Jobs, Real estate, Posts, People
  and City tracker each have the same list for their own. They keep the order they
  have on a listing's page, and Move up and Move down are in a row's right-click menu.
  At twelve sections New says "A site can have 12 sections. Delete one to add
  another."
  - **A new choice stays while you type it.** An empty one isn't saved until it has a
    name. Two choices saying the same thing mark the second one.
  - **A reworded choice keeps its stored name,** so every listing that picked it keeps
    its answer. The rules are `src/lib/directory/custom-fields-draft.ts` and
    `cleanCustomFields`.
- **A saved list's Saved column** counts everything in it. The open list has a card
  for its listings, and one for its properties, its people and its City tracker places when it has any
  (`real-estate-saves-and-alerts.md`).
- **Duplicates** has no Select (`duplicate-listings.md`).
- **Invitations** has a second kind, to post properties. A listing whose type is
  ticked under Who can add, in Real estate's left ⋮, offers "Invite to post properties". The
  email says how many properties are free. A listing can get each invitation once
  (`real-estate-posting.md`).
  - **It names who it goes to:** "joe@diner.com gets one email, asking them to claim
    their listing. It can't be taken back." Over 50, the question counts as it goes:
    "Sending 100 of 200".
  - **Ticks survive paging.** Only the ones that were refused stay ticked after a
    send, each with its reason.
- **A listing or a list you open is read ahead,** while the pointer is on its way to
  the row, so the right panel has nothing to wait for.

## Requests

- **A failed email never undoes an answer.** An orange message says the person wasn't
  reached, and an answer to several says how many weren't.
- **A report** is about a listing, an event, a deal, a job, a property, a person or a
  place, and Filter shows one kind. A closed one says what happened and when:
  "Dismissed" with its day.
- **An owner's change** shows only the fields that differ, the old answer crossed out
  over the new one. Opening hours show as seven days (`owner-opening-hours.md`).
- **A submission that is on the site already** can be rejected with a link to that
  listing.
- **A photo somebody sent** opens full size in a new tab.
- **An email or a phone number can be clicked.** Strangers type these, so only one
  plain address or one plain number becomes a link (`contact-link.tsx`). A claimant's link and
  a submission's website open in a new tab when they are web addresses. Anything else
  stays words.

## The right panel

- **A listing stays open** when it is not on the page in view: one opened from a link
  in another list, one past the first page or under another tab, and one an edit has
  just moved out of the list. A new search, filter, sort, tab or page that leaves it
  out opens the first row, and so does deleting it. A list of requests draws its
  record from the list, so there the first row opens whenever the open one is not in
  it.
- **A deleted record leaves the list at once and the next row opens.** The dashboard
  waits until the list has been read again (`router.invalidate({ sync: true })`), and
  only then opens another record. In the other order the deleted row stayed in the
  list until a reload. Without the wait the right panel opened the deleted record
  again. `delete-opens-next.test.tsx` holds both.
- **A bulk change reaches the open listing.** Its record is read again, so the next
  edit cannot save the old values back.
- **An address part saves by itself** when its box is left, never mid-word, because
  it moves the public page. One that is taken or isn't allowed is marked, with the
  reason under it, and everything else on the record keeps saving
  (`address-part.tsx`). Until 26 Dec 2026 a taken address stopped every other edit
  from saving.
- **A number field keeps what is typed.** 1.5, -3, .5 and 1,500 all save as
  themselves. Letters say "That isn't a number." under the box. Until 25 Dec 2026 the
  box threw away a point or a minus as it was typed, so 1.5 saved as 15 and -3 as 3
  (`listing-custom-fields.tsx`).
- **Every capped box counts its letters,** once 20 or fewer are left. The box stops at
  the cap, which is the same number the server checks.
- **Links never leave the dashboard.** A claim, a report, a spot or a saved list opens
  its listing on Listings. A click on a category's listing opens it on Listings,
  narrowed to that category.
- **A listing is picked by its name and address.** Every "Find a listing" box shows
  the address in grey under the name, so two branches can be told apart.
- **A category's fields are lines** in two tabs of Details: Name, Sits under and Photo in
  General, and Description, Search description and Page address in Page. Its Listings card lists every listing filed under it,
  in any status, A to Z ("Add a new block there to list all the listings linked to
  that catergory"), 25 at a time up to 200.
  - **Sits under** opens a search box over the categories (`pick-search-row.tsx`).
  - **A renamed one's old address** forwards (`old-addresses.md`).

## The open listing

A listing's fields are lines in Details: an icon and a name in grey, then the value.
Tyler asked for it on 21 Dec 2026: "Too much of essestinals info is hidden in the 3
dot dropdown. I want to bring it out into the right panel."

- **Details has three tabs.** General has Name, Status, Type, Categories, Rating, Owner,
  Saved by, Display order, Changes and the photos. Featured and Looks like show there
  only when they apply. Visit has Hours, Address and Map pin, then Phone, Website and
  Email under a small Contact heading. Page has Description, Search description and Page
  address.
- **A line that stops the save opens its tab.** A click on the words in Changes, such as
  "Fix the map pin to save", shows Visit with the Map pin box open.
- **The cards under it:** People, Where it appears, Claims and reports, one for each of
  the site's own sections, and Views. A listing that has both Where it appears and Claims
  and reports shows them as the two tabs of one card, Linked, each with its count. One of
  them alone keeps its own card. The People card links somebody, makes a
  new one, and sets their order here (`people-dashboard.md`).
- **Closing a listing** can put it on City tracker, and so can a "Closed for
  good" report (`city-tracker-dashboard.md`). Deleting one leaves its place up,
  and the question says so.
- **The header** has the name, its status and what the place is, such as "Portuguese ·
  Dovercourt Village": the primary category, then the category under the one
  the site picked as Neighbourhoods, in the left ⋮. A click on the name
  renames it, as the Name line does.
- **Categories** shows the last one as a chip, then how many more there are,
  such as "Thornhill +3 more" (Tyler, 21 Dec 2026: "It should select the last
  one and says +3 more"). The primary one counts as the first, so it shows,
  with its star, only when it is the only one. The box lists them all.
  In its box, the star beside a ticked category makes it the primary one.
  Unticking the primary one leaves the listing with none.
- **Hours** reads today's hours on the site's own clock ("11 AM to 9 PM"),
  Closed today, or None when no day is switched on.
- **Phone, Website and Email** each read the first link of that kind, and "1
  more" when there are two. Any of the three opens the whole list of links,
  which also holds directions links, other links and the social profiles.
- **Map pin** reads Pinned, None or Not finished. It fills in from the street
  address when the listing saves (Tyler, 21 Dec 2026: "why not just have it add
  automatically from site address?").
  - It needs the key under Search by town, in the left ⋮, the one events use for
    theirs. Without it the box says so, and the words open that row.
  - Changing the address moves the pin. An address is looked up once, and the
    Street address box saves when it is left, so half an address is never paid
    for. Approving a submission or an owner's change does the same.
  - A pin placed by hand is never moved, and one taken off by hand stays off
    until the address changes. `located_for` on the listing holds the address
    its pin came from. `src/server/directory/listing-pin.ts` has the rule.
    `drizzle/0174_cms_listing_pin_from_address.sql` adds it, and live has
    had it since 21 Dec 2026.
  - Eat Drink Toronto's old listings were filled from the City of Toronto's
    free address list on 21 Dec 2026 (Tyler: "download the city's list and fill
    them in", then "deploy and fill on live"): 3,169 on each database. `npm run pin:listings-from-city-list
    -- --site <subdomain> --list <address-points-4326.csv> --dry-run` shows
    what it would do, and without `--dry-run` it saves. The file is "Address
    Points (Municipal)" on open.toronto.ca. It fills only listings with no pin,
    and leaves one empty when the number or street is not on the list or the
    place is not in its postal code's area. It covers the city, not Thornhill or
    Markham.
  - Any other listing with an address and no pin gets one the next time it is
    saved, once the site has the key.
  - To place it by hand, paste a Google Maps link and it fills Latitude and
    Longitude at once.
  - It takes the link in the browser's address bar with the place open, or the
    two numbers a right-click on Google's map copies.
  - It uses the place's own spot. The "@" numbers in a link are only where the
    map was centred, and using them once pinned a Thornhill restaurant in
    Brampton.
  - A Share link (`maps.app.goo.gl`) has no spot in it. The box says so in red
    and says what to copy, and the pin stays as it was.
  - Open in Google Maps puts a marker on the pin, to check it.
  - The pin puts the listing on the site's map. It also gives its page a
    directions link when it has none of its own. The page draws no map itself.
- **Description** reads its first words, on one line. It opens in a wide dropdown with
  the writing tools, and saves by itself.
- **The photos row** is the last line of Details. It starts with the main photo, then the gallery, then a +
  that adds to the gallery. Clicking a photo changes it, and × takes it off.
  Gallery photos drag into order, or move with Space and the arrow keys. The
  main photo is kept apart from the gallery, so it does not drag.
- **Missing essentials are orange** on a published listing: Hours, Description,
  Categories and the main photo (`needs-work.md`).
- **Closed asks first** (`closed-listings.md`).
- **Owner** opens the listing on Invitations when it reads Not claimed and
  the listing can be invited: it is published and has an email. Otherwise it is
  plain words.
- **Featured** shows while a paid spot is running and opens it on Featured listings.
  It reads "Until Jan 12, 2027", or "Renews Jan 12, 2027" for a spot that is
  charged monthly.
- **Looks like** names each listing this one is paired with on Duplicates,
  and opens the pair. A pair marked Not a duplicate has no line.
- **A field that stops the save** turns red on its line, and Changes says
  which one. Clicking those words opens that line's box.
- **The site's own sections** are the same folding card as every other in the
  panel (Tyler, 21 Dec 2026: "should be the standard collapsible card"), with
  their fields as lines inside. A section with no fields is left out.
- **Claims and reports** lists the owner's claim, waiting claims and open
  reports. The card is left out when there are none.
- **Where it appears** lists the posts with its card in, its upcoming events and its
  live deals. An event shows its own day, "Tue, Nov 24", read as a calendar
  day. Clicking a row opens that post, event or deal.

The record is `records/listing-record.tsx` in the dashboard's folder. The words the
lines read are in `src/lib/directory/listing-lines.ts`.

## Overview

- **Four numbers on top:** Needs you, Views this week, Featured income and Featured
  now. Featured income names each currency, "$40 CAD" over "$200 USD", on a site that sells
  in one as well.
- **Most saved listings:** under the name is how many people saved it, and the pill says
  how many saves.
- **Send history:** the invitations sent. A row opens that listing on Invitations.
- **Plans offered** can be swapped in, and opens the plans in the ⋮. It was on
  Overview from the start until 31 Dec 2026, and a site that arranged its Overview
  keeps it.

## Why it draws in the browser only

The route has `ssr: false`. Drawn on the server, the shell's three-panel
frame has no Settings → Styling to read, so it drew the side panels at other
widths than the browser did, and React refused to patch the difference.

## Checking it

1. Open `http://localhost:3015/admin/listings`. The left panel has five
   rows, and the first listing opens on the right.
2. Change a listing's search description and wait a second. Changes reads
   Saved. Reload and the change is still there.
3. Right-click a listing row. The menu shows Select, Duplicate and
   Delete.
4. Click Needs you. What waits shows with the longest wait first, orange from three
   days. A row opens on the right with its own Approve and Reject.
5. Open `http://localhost:3015/admin/listing-claims`. It lands on Claims.
