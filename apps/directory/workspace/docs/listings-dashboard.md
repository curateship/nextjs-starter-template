# The Listings dashboard

Everything about a site's listings sits on one three-panel dashboard at
`/admin/listings`, laid out like the shell's Admin, CRM and Automations
dashboards. Tyler asked for it on 18 Nov 2026: "Cosolidate listings into one 3
panel dashboard. Match design pattern of the shell 1 to 1." Before that, each
part was a table page of its own, and every record opened in a window.

- **Where the code is:** `src/components/directory/listings-dashboard/`. The
  frame is `listings-dashboard.tsx`, and each row of the Dashboards block has
  a file in `sections/`.
- **The address:** `src/lib/directory/listings-dashboard-search.ts`. Listings
  is the row with no `section`. The open record is `?open=`.
- **An unknown `section=` opens Listings** instead of crashing the page. An
  old bookmark such as `?section=needs-work` or a typo is swapped for the
  cleaned address before the page loads (`withoutUnknownSection`, run in the
  route's `beforeLoad`). The Events dashboard does the same.
- **The left page's table:** `directory_listing_pages`, one row per site,
  from `drizzle/0155_cms_listing_pages.sql`. It is owed on live until the next
  deploy runs it.

## The rows

There are seventeen, in Tyler's order, records first and then the queues.
The Dashboards block lists six of them: Overview, Listings, Categories, Types,
Custom fields and Outreach. Submissions, Claims, Owner
changes, Reports, Duplicates, Needs work, Saved lists, Promotions,
Awards, Deals from owners and Placements sit in the ⋮ of Listings' header instead
(see "Listings' header" below).

| Row | What it holds | Its pill counts |
| --- | --- | --- |
| Overview | Widgets, no right panel | Widgets shown |
| Listings | Every listing | Every listing |
| Categories | The category tree | Every category |
| Types | The kinds of place the site lists | Every type |
| Custom fields | The site's own sections of fields | Every section |
| Promotions | The site's deals, each at one listing | Every deal |
| Awards | The site's readers' choice awards | Every award |
| Submissions | Listings the public asked for | Waiting ones |
| Claims | People asking to look after a listing | Waiting ones |
| Owner changes | Changes owners asked for | Waiting ones |
| Deals from owners | Deals and changes owners sent | Waiting ones |
| Reports | Problems visitors reported | Open ones |
| Duplicates | Pairs of listings that look like the same place | Every pair |
| Needs work | Published listings missing a photo, hours, a write-up or a category | Every one |
| Placements | Featured spots sold | Running ones |
| Saved lists | Visitors' saved lists | Every list |
| Outreach | Unclaimed listings to invite owners to | Every one with an email |

- **Hiding and moving rows:** the block's ⋮ hides any of its rows but
  Overview and drags them into order. The twelve rows under Listings' header are not in
  this list and cannot be hidden. The choice is the site's, saved with its page.
  A row added after a site dragged its rows goes in its own place, after the
  row it follows above, not at the end.
- **Promotions and Deals from owners moved in on 18 Nov 2026** (Tyler: "we
  have to move promotions in the new dashboard too"), since every deal
  belongs to one listing. `workspace/docs/promotions.md` says what is
  particular to them.
- **Featured plans left the rows on 21 Dec 2026** (Tyler: "move feature plans
  into the 3 dot dropdown"). They are in General of the left page's ⋮ (see
  "The left page" below).
- **Awards joined on 13 Dec 2026,** after Promotions (Tyler's pick, directory
  task 50), as "Votes", and were renamed Awards on 14 Dec 2026 because the
  row lists awards, not votes. The address still reads `section=votes`.
  `readers-choice-vote.md` says how an award works.
- **Types joined on 21 Dec 2026,** after Categories (Tyler: "A Types row").
  `listing-types.md` says what a type is for.
- **Duplicates and Needs work joined on 24 Nov 2026** (Tyler's picks: "Merge
  duplicate listings", "Needs work list"), after Reports. Neither has Mass
  select. `duplicate-listings.md` and `needs-work.md` say how each works.
- **Owner changes has a row of its own.** It was the second table on the old
  Claims page, and a row has one header only.
- **Old addresses forward.** `/admin/listing-fields`, `listing-submissions`,
  `listing-claims`, `listing-reports`,
  `listing-saves`, `listing-outreach`, `/admin/categories`,
  `/admin/promotions` and `/admin/promotion-requests` each go to their
  row with the same search, filters and open record. `listing-claims?request=`
  goes to Owner changes. A link to one submission, claim, owner change, deal
  request or report shows every status, so one already decided is still in the list
  rather than left out by the Waiting filter. The admin emails in `src/server/directory/notify.ts`
  link straight to the rows.
- **Event submissions stays where it was,** at `/admin/event-submissions`.

## Listings' header

Listings' header shows six tabs, then a ⋮ that holds all fourteen (Tyler, 4 Dec
2026: "All these should be moved from the dashboard links to the listings
tabs", then "add a 3 vertical dot dropdown and hide the rest in there", and
21 Dec 2026: "have 6 tabs shown and I want to be able to drag and drop the
orders").

- **The fourteen:** Published, Draft, Closed, Submissions, Claims, Owner
  changes, Reports, Duplicates, Needs work, Saved lists, Promotions,
  Awards, Deals from owners and Placements. A site starts in that order.
- **The first six are the tabs.** The ⋮ lists every one with a line under the
  sixth. Dragging a row in the ⋮ changes the order, and a row dragged above the
  line becomes a tab.
- **The order is the site's**, so every admin of the site sees the same tabs.
  It is saved with the left page, in `directory_listing_pages.sections`. Rows
  drag only once that page is read, so a save never empties the site's hidden
  and dragged Dashboards rows.
- **Each has a count** in a grey pill: listings, what is waiting, every pair,
  every listing that needs work, every saved list, deal and award, and
  the placements running.
- **Saved lists joined on 21 Dec 2026** (Tyler: "move saved list, guides into
  listings dropdown"). Guides joined with it, and left on 29 Dec 2026 when
  guides became posts (`posts.md`). Promotions, Awards, Deals from owners and
  Placements joined the same day (Tyler: "move all these into the dropdown as
  well").
- **Picking one opens that row**, with its own header, filters and right
  panel, the same as before. Its address keeps its own `section`, so old
  links, the Needs you block and the admin emails still land on it.
- **While one from below the line shows,** it is drawn as a seventh tab, so the
  header says where you are. The Dashboards block keeps Listings picked for
  every tab.
- **When the header is too narrow** the tabs scroll sideways, with the picked
  one in sight. The ⋮ stays where it is.
- **The same tabs and ⋮ start all thirteen headers** (Listings and the twelve), so
  switching never moves them. `ListingsTabs` in
  `src/components/directory/listings-dashboard/listings-tabs.tsx` draws them.
- **How the ⋮ looks:** it is the shell's standard ⋮ menu
  (`docs/shell/folding-menu.md`), through `DotsMenu` in `dots-menu.tsx` beside
  it, and its rows are `TabRows` in `tab-rows.tsx`. The People dashboard's ⋮ uses
  the same two files.
- **The counts:** on Listings, Published, Draft and Closed count the
  listings for the search and category in view. On the twelve, they count every
  listing on the site, read with the left page's counts.
- **On a phone** the shell's header shows no tabs at all, so Draft, Closed
  and the ⋮ are not there. The rows in the ⋮ open on a phone only from the
  Needs you block or a link. Needs you holds submissions, claims, owner
  changes, reports and deals from owners. The other seven need a link.

## The left page

The site's own page of blocks, saved 700ms after typing stops, under a
cover photo when one is set. Every admin of the site shares it.

- **Dashboards block:** fixed. The editor refuses to delete it, and the
  server puts it back at the top of a page saved without it.
- **Needs you block:** the oldest waiting submissions, claims, owner changes,
  deals from owners and reports, all kinds together, five rows and then Show all. Each row says
  how long it has waited, with an amber dot from three days. A row opens its
  record.
- **Categories block:** every one of the site's categories, biggest first, with empty ones last at 0, so "Show all" lists the same number as the Categories row.
  Pressing one narrows Listings to it and keeps the other filters. Pressing it
  again lets it go.
- **The +** opens New listing over the middle.
- **The ⋮** has three tabs. General holds the cover photo, the featured plans
  and Lock the notes. Widgets holds Overview's rows and spots. Claims holds
  what the site says about claiming, which sat in a card on the old Claims
  page.
- **Featured plans** are rows in General, under Page (Tyler, 21 Dec 2026: "the
  plans should be in general, not a tab"). Those on sale come first. A row has
  a green dot on sale or a grey one off, and the price. A plan that sells a
  set number of spots also says "2 of 3", counting checkouts still open.
  `featured-plans.tsx` draws them.
- **A plan opens in a window** with every field and Save changes, not on the
  right. New plan is the last row of the group. Duplicate and Delete are at the
  window's foot, and a copy is not made until Create plan is pressed. A box
  that stops the save turns red, and a message names it. "For" (Listings,
  Events, Deals or Properties) is fixed once a plan is made. A plan for
  Properties has "Top of" with the whole Real estate page or one
  neighbourhood (`real-estate-featured.md`).
- **Old links still work:** `/admin/listing-featured` and `?section=plans`
  open the dashboard with the ⋮ open at General.

## The middle

Every row has the same header and table, the shell's `CrmListHeader` and
`CrmTable`.

- **Header, left to right:** the row's icon and name, the "N selected" menu
  while rows are ticked, the search box, Select, Filter, then the one New …
  button where the row makes things.
- **Filter is remembered** per person and site in this browser, for each row
  on its own (Tyler's pick: "remembered per person and site"). Going back to a
  row from the Dashboards block brings its filters back.
  `useRememberedFilters` in `section-parts.tsx` keeps them.
- **Every row has a right-click menu** (Tyler, 18 Nov 2026: "Make sure right
  click is enabled for mass select, duplicates and delete"). It starts with
  Mass select, then Duplicate where the admin makes the record (listings,
  categories, types, custom fields), then Delete in red where a record
  can be deleted. A row that is a decision rather than a record (a
  submission, claim, owner change, report or placement) offers Mass select
  and its own action where it has one. An outreach row has each invitation
  its listing can still get, and a pair of duplicates has Not a duplicate.
- **What Select does on each row:**
  - Listings: Set a category, Set a type, Publish, Unpublish and Delete.
  - Categories, Types, Custom fields and Saved lists: Delete.
  - Submissions and Claims: Reject.
  - Owner changes: Turn down.
  - Reports: Mark fixed and Dismiss.
  - Placements: Revoke.
  - Outreach: Send invitations.
- **Approving stays one at a time.** Submissions, claims and owner changes
  approve only from the record. Handing out several listings unread, or
  applying several people's edits unread, is what those queues exist to stop.
  Rejecting several at once is allowed, and each one still emails its person.
- **A batch that only partly works says how far it got:** "3 of 5 rejected.
  Joe's Diner, Café Bleu could not be, and stay ticked." Every row is tried,
  the list is read again, and the refused rows stay ticked so the same
  action can be tried again on exactly them. When every row was refused, the
  message is the server's own reason for the first one. No reason is ever
  guessed: Placements used to blame any failure on "not running any
  more". One function says this for every row
  and for the Events dashboard's Sign-ups (`batchOutcome` in
  `src/components/directory/listings-dashboard/batch-outcome.ts`).
- **Outreach has a second invitation, to post properties.** A listing whose
  Type is ticked in Settings → Directory → Real estate offers "Invite to post
  properties", on its own row and in the selection menu. The email says how
  many properties are free. A listing can get each invitation once, and the
  right panel and the send history say which one went
  (`real-estate-posting.md`).
- **An invitation names who it goes to.** Sending one asks "Invite Joe's
  Diner?" and says "joe@diner.com gets one email, asking them to claim their
  listing. It can't be taken back." Sending several says how many. Over 50,
  the window counts as it goes: "Sending 100 of 200".
- **Outreach keeps the unsent rows ticked.** Invitations go one listing after
  another, and a send that stops partway leaves the rows it never reached
  ticked, so Send invitations can carry on from there. A failed send's reason
  shows in full on its card, not cut to one line.
- **A single Reject asks first, the same as a batch does.** Reject on one
  submission, claim or owner deal, Turn down on one owner change, and Dismiss
  on one report each open an "Are you sure?" window naming who is emailed,
  from the footer, the ⋮ and Submissions' "Reject, point to it". Approve
  and Mark fixed do not ask. `useAskFirst` in `queue-parts.tsx` draws it.
- **A note belongs to its own request.** The note under Submissions, Claims,
  Owner changes and Deals from owners stays with the row it was typed for.
  Click another row and its box is empty; come back and the note is there. It
  goes once that request is answered, when another dashboard is opened from
  the left menu, or on a reload. An answer that failed keeps it. Rejecting
  ticked rows sends no notes, and drops the ones typed for them.
  `useKeptNotes` in `queue-parts.tsx` holds them.
- **One word for waiting.** Every queue's status reads Waiting, Approved and
  Rejected (Owner changes said "Needs review" and "Applied" until
  24 Nov 2026), the word the age chip uses. Only the words on screen changed;
  the stored values are the same.
- **A queue opens on its waiting records.** Status in Filter shows the
  others, and All shows every one. A search or a status that leaves nothing
  says "No claims match those filters." (or the search words) with a `Clear
  filters` button, which goes back to the waiting records. The filter is
  remembered per row, so this is how a queue that opens empty finds its way
  back.
- **A failed email never undoes a decision.** Submissions, Claims and Owner
  changes all say so in amber when the person was not reached, such as
  "Approved. The listing is theirs now, but the email to the sender could not
  be sent." A batch says how many were not reached.
- **Only the red buttons throw something away.** Dismiss on a report is red,
  in its ⋮, in Select and in its window. Mark fixed and Send invitation ask
  in the plain style.
- **A closed report's line on top** says what happened and when: "Dismissed on Dec
  3, 2026.", the way the other queues word a decided record.
- **Waiting time:** Submissions, Claims, Owner changes and Reports show how
  long each record has waited. From three days the chip turns amber (Tyler,
  18 Nov 2026, picked 3 days). Once a record is decided, the same column
  shows the day it was decided, and its status sits in a Status column of
  its own in every queue.
- **The footer's approve button says "Approve"** in every queue, and the line
  on top says what approving does ("Approving publishes it straight away"). The right panel opens 172px wide at 1280, and "Approve and publish"
  ran past its edge. The ⋮ keeps the longer words.
- **A decided submission's ⋮** has no Approve or Reject. It used to show them
  greyed out; with nothing left to do there is no ⋮ at all, unless the
  submission became a listing, when the ⋮ opens it.
- **Listings** show one status at a time behind the header's Published,
  Draft and Closed tabs, Published first unless the site dragged them, each tab with its count for the
  words and category in view (Tyler, 18 Nov 2026: "Add tabs to the listing in
  the header seperated by Published, Draft and Closed"). Each tab pages on
  its own, and the tab picked is in the address as `status`. Folding status
  headings came first and were dropped: one page was shared by all three, so
  Draft and Closed opened empty ("draft and close does not show when
  untoggled"), and a Show all that narrowed to one status left no way back
  ("now I cant go back to published or closed").
- **Each listing's row starts with its featured photo**, 28px with rounded
  corners, or the shop icon on a grey square when it has none (Tyler: "Add a
  thumbnail for the listing"). The search also finds the street address and
  any category's name.
- **Categories** fold by family. A top-level category with subcategories is
  a heading over itself and every category under it. Categories with no
  parent and no children sit last under "On their own". Pressing a count opens
  Listings narrowed to that category. The count is of listings that exist:
  it used to count the category's links alone, and a link left behind by a
  listing removed outside the app made Food read 2 in the table and 0 in its
  own Listings card. A listing deleted in the app takes its links with it.
- **Custom fields** lists the listing sections only; the Events dashboard has
  the same row for the events' own list (`events.md`), the Jobs dashboard
  for the jobs' (`jobs-dashboard.md`), and the Real estate dashboard for the
  properties' (`real-estate-dashboard.md`). They keep the order
  they have on a listing's page. Move up and
  Move down are in a row's right-click menu and its ⋮. New section never
  greys out: at twelve sections it opens and says "A site can have 12
  sections. Delete one to add another."
- **A new choice or row field stays while you type it.** An empty one stays on
  screen and is not saved until it has a name. The panel takes only the stored
  names from a save, matched by id, so nothing being typed is replaced.
  - A choice that had a name and was emptied holds the save: "Give every
    choice a name to save".
  - Two choices saying the same thing mark the second one, "Another choice
    already says this."
  - A reworded choice keeps its stored name, so every listing that picked it
    keeps its answer. A choice written only in other letters, such as 寿司,
    gets a stored name of its own.
  - The rules are `src/lib/directory/custom-fields-draft.ts` and
    `cleanCustomFields`.
- **Placements** ending within seven days are tinted amber and come first.
  A property's spot is marked Property, and "Open the property" in its ⋮
  opens the spot in Admin → Real estate → Featured properties.
- **A saved list's Saved column** counts its listings and its properties. The
  open list has a Properties card when it holds one, with a remove button on
  each, and its line on top then says "10 in the list"
  (`real-estate-saves-and-alerts.md`).
- **Outreach** ticks survive paging. Sending to more than 50 owners goes out
  in groups of 50, one after another, and a refused group says how many went
  before it.
- **Rows open at once.** Listings and Saved lists read a record
  while the pointer is on its way to the row, so the right panel has nothing
  to wait for. The other rows already hold their records.

## The right panel

Every record opens in the shell's `RecordFrame`: its icon or photo, its name
and one line, its ⋮, and the collapse button. There is no ×. A first visit
opens the first row, and after that the dashboard remembers the record.

- **A listing stays open** when it is not on the page in view: one
  opened from a link in another row, one past the first page or under
  another tab, and one an edit has just moved out of the list (set to Closed,
  or renamed away from the search). A new search, filter, sort, tab or
  page that leaves it out opens the first row; deleting it does too. The
  queue rows draw their record from the list, so there the first row opens
  whenever the open one is not in it.
- **A deleted record leaves the list at once and the first row opens.** This
  holds on Listings, Needs work, Awards and Promotions. The dashboard
  waits until the list has been read again (`router.invalidate({ sync: true })`),
  and only then opens another record. In the other order the deleted row stayed
  in the list until a reload. Without the wait the right panel opened the
  deleted record again. `delete-opens-next.test.tsx` holds both, for the Events
  and Jobs dashboards too.
- **A bulk change reaches the open listing.** Publish, Unpublish, Set a
  category or Set a type on ticked rows that include the open listing reads its record
  again, so the next edit cannot save the old values back.

- **Records save themselves.** A listing, category, type, custom section
  or saved list saves 700ms after the last change, or at once when
  another record opens. The line on top says Saving or Saved. A field the server
  would refuse (an empty name, a rating that is not a number, half a map pin)
  holds the save, and that line says which field to fix. Leaving the record
  then says its last changes were not saved.
- **The red words on top open the box to fix** on a listing, an event and a
  category: the ⋮ opens on the right tab with the cursor in the box.
- **An address part saves by itself** when its box is left, never mid-word,
  because it moves the public page. One that is taken or isn't allowed is
  marked, with the reason under it, and everything else on the record keeps
  saving. The header line and the page link keep the saved address until a new
  one is accepted. Listings, events, deals, categories, awards, jobs
  and properties all work this way (`address-part.tsx`). Until 26 Dec 2026 a
  taken address stopped every other edit from saving.
- **A number field keeps what is typed.** 1.5, -3, .5 and 1,500 all save as
  themselves. Letters say "That isn't a number." under the box, and nothing
  half-typed is saved: the record keeps the number it had. Until 25 Dec 2026
  the box threw away a point or a minus as it was typed, so 1.5 saved as 15
  and -3 as 3. The same box is on events, jobs, properties and an owner's
  own form (`listing-custom-fields.tsx`).
- **The record ⋮** has grouped rows, then actions, then the red one under a
  line. Tabs show only when there are two or more. A ⋮ with actions alone, such
  as a claim's, is the plain ⋮ menu, as wide as its longest row, and a record
  with nothing to do has no ⋮. `RecordMenu` in `section-parts.tsx` picks the
  look, for every Directory dashboard.
  In a ⋮ with settings, what is inside sits 12px from every edge, and the red
  row has 12px between it and the line above.
- **A waiting change** (an owner's change, a changed deal, a person's page, a
  job, a property) shows only the lines that differ, with the record's own
  icons: the old answer crossed out over the new one. `PropertyChange` in
  `property-rows.tsx` draws all five.
- **A fact in a card** (`detail-rows.tsx`) has its value under its label in a
  panel too narrow for both, starting from the left.
- **A listing's fields are lines in the panel** (see "The open listing"
  below). Its ⋮ holds Search description, Address part and Display order, then
  Owner, Saved by and Views, then Where it appears, then Duplicate and Delete
  listing.
- **The line under the header** says how the record stands: Saved, what stops a
  save, or what approving will do. It stays put while the record scrolls. It
  was in the footer until 29 Dec 2026 (Tyler: "move all the status indicator to
  the top"). Every record in Listings, Events, Jobs, Real estate and Posts
  works this way, and so do the shell's panels, such as Broadcasts and Leads.
- **The footer** holds the record's buttons alone: Publish or
  Unpublish, Approve or Reject, Mark fixed or Dismiss, Send invitation.
- **Long free text in a card**, such as why a placement was revoked or the
  link a claimant gave, wraps under its label in full instead of being cut
  off. The claimant's link opens in a new tab when it is a web address,
  and so does a submission's Website (`ProofLink` in `section-parts.tsx`).
  Anything that is not a web address stays plain text.
- **A search that empties a queue says so.** Needs work, Duplicates, Outreach,
  Placements, Submissions, Claims, Reports, Owner changes and Deals from
  owners show "No match. Clear the search to see them here." on the right
  when a search or a filter left nothing, instead of claiming the site has
  none.
- **Every capped box counts its letters** beside its label: a deal's
  and an event's title (200), a deal's headline, an event's
  place name and street address, and its tickets link. So do the New listing
  (200), New event (200) and New category (120) names, a category's Name (120)
  and Page description (500), a Type's or job Kind's name, a Custom fields
  section's name, and the three claim texts in the Claims tab of the left ⋮
  (the button 80, the two messages 300), an award's questions and a custom
  field's name. A choice and a row field show theirs only near the limit,
  because the panel is narrow. The box stops at the cap, which is
  the same number the server checks.
- **A saved list's addresses are cut short** with "…" so a long one never
  pushes the name out. The Duplicates row's address shares the spare width
  with the listings' names, and is cut only when the list has no room left
  (`src/lib/layout/spare-width-cell.ts`). The × beside a listing in a saved list, a deal's
  claims and an event's sign-ups is one size everywhere.
- **A category's ⋮ holds its fields** (Tyler, 24 Nov 2026: "for categories.
  move this into the 3 dot dropdown"). Its General tab is one grey list, The
  category: Name, Address part, Page description, Search description, Photo
  and Sits under. Then New category under it, Duplicate and Delete. The
  header has a link to the category's page, and a renamed one's old address
  forwards (`old-addresses.md`).
- **Sits under opens a search box over the categories**, which scroll in a
  ScrollArea rather than the browser's own bar (Tyler, 24 Nov 2026: "this
  should use areascroll"). The tree shows by indent, typing narrows it to
  the matches, and Enter picks the first. New category opens the same list,
  with "Nothing, it is top level" first. It is `PickSearchRow` in
  `src/components/directory/pick-search-row.tsx`, built from the shell's row
  so no shell file changes.
- **A category's panel lists its listings** ("Add a new block there to list
  all the listings linked to that catergory"). The Listings card counts every
  listing filed under it, in any status, and lists them A to Z. Each looks
  exactly like its row in the Listings table ("the listing should look
  exactly like this"): its photo, the name in grey that turns black while
  pointed at, and its categories under it. It shows 25, and each Show more reads
  25 more, up to 200. Past that, Open its listings in the footer shows the
  rest. Pressing a listing opens it on the Listings row, narrowed to this
  category and on that listing's own status tab.
- **An owner change** shows each field they touched twice: what the listing
  says now, then what they asked for. Opening hours show as two weeks of
  seven days each (`owner-opening-hours.md`).
- **Links never leave the dashboard.** A claim, report, placement or saved
  list opens its listing on the Listings row. Events and deals open on their
  own admin pages, which are not part of Listings.
- **A new record** starts from a small New … dropdown under its button, then
  opens on the right. Create with a needed box empty says why under the box
  and puts the cursor there: a name, a deal's listing, or an event's day and
  time. Opened again, it starts with nothing marked.
- **A listing is picked by its name and address.** Every "Find a listing" box
  shows the address in grey under the name, so two branches can be told apart.
- **An email or a phone number can be clicked** on a claim, a submission, a
  report, a deal request, an event suggestion and in Who claimed: it starts an
  email or a call. Strangers type these, so only one plain address or one
  plain number becomes a link (`contact-link.tsx`). Anything else stays words.
- **A question names what goes.** "Revoke Joe's Diner's placement?" gives the
  buyer's email, "Delete Date night?" gives the owner's name, and the × beside
  a place in a saved list asks before taking it out.

## The open listing

A listing's fields are lines in the right panel: an icon and a name in
grey, then the value. Tyler asked for it on 21 Dec 2026: "Too much of
essestinals info is hidden in the 3 dot dropdown. I want to bring it out into
the right panel. I want to list things like this", of Travel's open activity.
Those words replaced his rule of 24 Nov 2026 that kept every field in the ⋮. An
event and a category still keep their fields in their ⋮.

Three fields stay in the ⋮, because they are rarely changed: Search
description, Address part and Display order (Tyler, 21 Dec 2026: "these can
stay in the 3 dot dropdown"). Display order's box says "Lower numbers show
first."

Two more groups are in the ⋮ under them (Tyler, 21 Dec 2026): Owner, Saved by
and Views ("move these back into the 3 dot dropdown"), and Where it appears.

- **Clicking a line** opens a small box beside it, or a list to pick from. The
  value sits under its name in a narrow panel, and beside it once the lines
  have 17.5rem.
- **The order, top to bottom:**
  1. Type, Status, Categories, Rating, Hours, Street address, Map pin, Phone,
     Website, Email, Write-up.
  2. The row of photos. A property's Photos and Floor plans are the same row
     with its own limit (`real-estate-dashboard.md`).
  3. Featured and Looks like, each only when it applies.
  4. The folding cards: one for each of the site's own sections, then People,
     then Claims and reports. The People card links somebody, makes a new one,
     and sets their order here (`people-dashboard.md`).
- **Closing a listing** can put it on City tracker, and so can a "Closed for
  good" report (`city-tracker-dashboard.md`). Deleting one leaves its place up,
  and the question says so.
- **The header** has the name and what the place is, such as "Portuguese ·
  Dovercourt Village": the primary category, then the category under the one
  the site picked in Settings → Directory → Listing pages. A click on the name
  renames it. A name past 200 letters is refused in words and stays in the box,
  because the shell's box has no letter counter.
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
  - It needs the site's Google key in Settings → Directory → Search by town or
    postal code, the one events use for theirs. Without it the box says so.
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
- **Write-up** reads its first words, on two lines at most (Tyler, 21 Dec 2026:
  "this should show a few words from the begining"). It opens in a window, because the panel is too narrow to write in.
  It saves by itself and closes with Done.
- **The photos row** starts with the featured photo, then the gallery, then a +
  that adds to the gallery. Clicking a photo changes it, and × takes it off.
  Gallery photos drag into order, or move with Space and the arrow keys. The
  featured photo is kept apart from the gallery, so it does not drag.
- **Missing essentials are amber** on a published listing: Hours, Write-up,
  Categories and the featured photo, by the Needs work row's own rule
  (`needs-work.md`).
- **Closed asks first** (`closed-listings.md`).
- **Owner**, in the ⋮, opens the listing on the Outreach row when it reads Not claimed and
  the listing can be invited: it is published and has an email. Otherwise it is
  plain words.
- **Views**, in the ⋮, reads every view and this week's. Its box has the last 7 days, 30
  days, year and all time.
- **Featured** shows while a paid spot is running and opens it on Placements.
  It reads "Until Jan 12, 2027", or "Renews Jan 12, 2027" for a spot that is
  charged monthly.
- **Looks like** names each listing this one is paired with on the Duplicates
  row, and opens the pair. A pair marked Not a duplicate has no line.
- **A field that stops the save** turns red on its line, and the line on top
  says which one. Clicking those words opens that line's box.
- **The site's own sections** are the same folding card as every other in the
  panel (Tyler, 21 Dec 2026: "should be the standard collapsible card"), with
  their fields as lines inside. A section with no fields is left out.
- **Claims and reports** lists the owner's claim, waiting claims and open
  reports. The card is left out when there are none.
- **Where it appears**, in the ⋮, lists the posts with its card in, its upcoming events and its
  live deals. An event shows its own day, "Tue, Nov 24", read as a calendar
  day. Clicking a row opens that post, event or deal.

The record is `records/listing-record.tsx` in the dashboard's folder. The line
look is `src/components/directory/property-rows.tsx`, copied from Travel
because the shell's own rows are the grey boxed ones a ⋮ uses. The words the
lines read are in `src/lib/directory/listing-lines.ts`.

## Overview

Two panels, the left page and the widgets, with no right panel. The widgets
are what used to sit above or beside the old tables:

- Featured income, Running placements and Plans offered, from the Featured
  page's three cards. Plans offered says it in words under the figure: "2 of 3
  plans on sale.", or "None on sale. 1 plan is switched off." Featured income
  and Running placements open Placements, and Plans offered opens the plans in
  the ⋮. Featured income names each currency, "$40 CAD" over "$200 USD", on a
  site that sells in one as well.
- Most saved listings, from the Saves page. A row opens the listing. Under the
  name is how many people saved it, and the pill on the right says how many
  saves ("3 saves"), so the two numbers never read as one.
- Send history, from the Outreach page. A row opens that listing on the
  Outreach row.

The gap under a top widget is dragged up or down to change that widget's
height, and the gap between two columns is dragged left or right to change the
columns' widths. Both are saved with the site's layout. The rules are the
shell's, in `docs/shell/admin-blocks-and-widgets.md`. Featured income scrolls when it
holds more than one currency and the widget is short.

## Why it draws in the browser only

The route has `ssr: false`. Drawn on the server, the shell's three-panel
frame has no Settings → Styling to read, so it drew the side panels at other
widths than the browser did, and React refused to patch the difference.

## Checking it

1. Open `http://localhost:3015/admin/listings`. The left page shows the
   Dashboards, Needs you and Categories blocks, and the first listing opens on
   the right.
2. Change a listing's search description and wait a second. The line on top says
   Saved. Reload and the change is still there.
3. Right-click a listing row. The menu shows Mass select, Duplicate and
   Delete.
4. Open the ⋮ after Closed in the Listings header and pick Submissions.
   Waiting submissions show, with amber chips from three days, and
   "Submissions" sits beside the ⋮ with the line under it.
5. Open `http://localhost:3015/admin/listing-claims`. It lands on the Claims
   row.
