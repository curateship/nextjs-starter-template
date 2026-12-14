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

There are eighteen, in Tyler's order, records first and then the queues.
The Dashboards block lists twelve of them. Submissions, Claims, Owner
changes, Reports, Duplicates and Needs work sit in the ⋮ of Listings' header
instead (see "Listings' header" below).

| Row | What it holds | Its pill counts |
| --- | --- | --- |
| Overview | Widgets, no right panel | Widgets shown |
| Listings | Every listing | Every listing |
| Categories | The category tree | Every category |
| Custom fields | The site's own sections of fields | Every section |
| Guides | The guides the editor writes | Every guide |
| Promotions | The site's deals, each at one listing | Every deal |
| Awards | The site's readers' choice awards | Every award |
| Submissions | Listings the public asked for | Waiting ones |
| Claims | People asking to look after a listing | Waiting ones |
| Owner changes | Changes owners asked for | Waiting ones |
| Deals from owners | Deals and changes owners sent | Waiting ones |
| Reports | Problems visitors reported | Open ones |
| Duplicates | Pairs of listings that look like the same place | Every pair |
| Needs work | Published listings missing a photo, hours, a write-up or a category | Every one |
| Featured plans | What the site sells the top of its pages for | Every plan |
| Placements | Featured spots sold | Running ones |
| Saved lists | Visitors' saved lists | Every list |
| Outreach | Unclaimed listings to invite owners to | Every one with an email |

- **Hiding and moving rows:** the block's ⋮ hides any of its rows but
  Overview and drags them into order. The six rows in Listings' ⋮ are not in
  this list and cannot be hidden. The choice is the site's, saved with its page.
  A row added after a site dragged its rows goes in its own place, after the
  row it follows above, not at the end.
- **Promotions and Deals from owners moved in on 18 Nov 2026** (Tyler: "we
  have to move promotions in the new dashboard too"), since every deal
  belongs to one listing. `workspace/docs/promotions.md` says what is
  particular to them.
- **Awards joined on 13 Dec 2026,** after Promotions (Tyler's pick, directory
  task 50), as "Votes", and were renamed Awards on 14 Dec 2026 because the
  row lists awards, not votes. The address still reads `section=votes`.
  `readers-choice-vote.md` says how an award works.
- **Duplicates and Needs work joined on 24 Nov 2026** (Tyler's picks: "Merge
  duplicate listings", "Needs work list"), after Reports. Neither has Mass
  select. `duplicate-listings.md` and `needs-work.md` say how each works.
- **Owner changes has a row of its own.** It was the second table on the old
  Claims page, and a row has one header only.
- **Old addresses forward.** `/admin/listing-fields`, `listing-submissions`,
  `listing-claims`, `listing-reports`, `listing-featured`, `listing-guides`,
  `listing-saves`, `listing-outreach`, `/admin/categories`,
  `/admin/promotions` and `/admin/promotion-requests` each go to their
  row with the same search, filters and open record. `listing-claims?request=`
  goes to Owner changes. A link to one submission, claim, owner change, deal
  request or report shows every status, so one already decided is still in the list
  rather than left out by the Waiting filter. The admin emails in `src/server/directory/notify.ts`
  link straight to the rows.
- **Event submissions stays where it was,** at `/admin/event-submissions`.

## Listings' header

Listings' header holds Published, Draft and Closed as tabs, then a ⋮ (Tyler,
4 Dec 2026: "All these should be moved from the dashboard links to the
listings tabs", then "add a 3 vertical dot dropdown and hide the rest in
there").

- **The ⋮ holds six rows:** Submissions, Claims, Owner changes, Reports,
  Duplicates and Needs work, each with the count its pill had on the left
  (what is waiting, every pair, every listing that needs work), in the same
  grey pill the tabs' counts use, at the row's right edge.
- **Picking one opens that row**, with its own header, filters and right
  panel, the same as before. Its address keeps its own `section`, so old
  links, the Needs you block and the admin emails still land on it.
- **While one of the six shows,** its name and count sit beside the ⋮ with
  the line under them, so the header says where you are. The Dashboards
  block keeps Listings picked.
- **The same tabs and ⋮ start all seven headers** (Listings and the six), so
  switching never moves them. `ListingsTabs` in
  `src/components/directory/listings-dashboard/listings-tabs.tsx` draws them.
- **The counts:** on Listings, Published, Draft and Closed count the
  listings for the search and category in view. On the six, they count every
  listing on the site, read with the left page's counts.
- **Deals from owners stays in the Dashboards block,** beside Promotions,
  because those are deals rather than listings.
- **On a phone** the shell's header shows no tabs at all, so Draft, Closed
  and the ⋮ are not there. The six rows open on a phone only from the Needs
  you block or a link.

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
- **The ⋮** has three tabs. General holds the cover photo and Lock the notes.
  Widgets holds Overview's rows and spots. Claims holds what the site says
  about claiming, which sat in a card on the old Claims page.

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
  categories, custom fields, guides, plans), then Delete in red where a record
  can be deleted. A row that is a decision rather than a record (a
  submission, claim, owner change, report, placement or outreach row) offers
  Mass select alone.
- **What Select does on each row:**
  - Listings: Set a category, Publish, Unpublish and Delete.
  - Categories, Custom fields, Guides, Featured plans and Saved lists:
    Delete.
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
  guessed: Placements and Featured plans used to blame any failure on "not
  running any more" or "has purchases". One function says this for every row
  and for the Events dashboard's Sign-ups (`batchOutcome` in
  `src/components/directory/listings-dashboard/batch-outcome.ts`).
- **Outreach keeps the unsent rows ticked.** Invitations go one listing after
  another, and a send that stops partway leaves the rows it never reached
  ticked, so Send invitations can carry on from there. A failed send's reason
  shows in full on its card, not cut to one line.
- **A single Reject asks first, the same as a batch does.** Reject on one
  submission, claim or owner deal, Turn down on one owner change, and Dismiss
  on one report each open an "Are you sure?" window naming who is emailed,
  from the footer, the ⋮ and Submissions' "Reject, point to it". Approve
  and Mark fixed do not ask. `useAskFirst` in `queue-parts.tsx` draws it.
- **One word for waiting.** Every queue's status reads Waiting, Approved and
  Rejected (Owner changes said "Needs review" and "Applied" until
  24 Nov 2026), the word the age chip uses. Only the words on screen changed;
  the stored values are the same.
- **A queue opens on its waiting records.** Status in Filter shows the
  others, and All shows every one.
- **Waiting time:** Submissions, Claims, Owner changes and Reports show how
  long each record has waited. From three days the chip turns amber (Tyler,
  18 Nov 2026, picked 3 days). Once a record is decided, the same column
  shows the day it was decided, and its status sits in a Status column of
  its own in every queue.
- **The footer's approve button says "Approve"** in every queue, beside a
  line that says what approving does ("Approving publishes it straight
  away"). The right panel opens 172px wide at 1280, and "Approve and publish"
  ran past its edge. The ⋮ keeps the longer words.
- **A decided submission's ⋮** has no Approve or Reject. It used to show them
  greyed out; with nothing left to do there is no ⋮ at all, unless the
  submission became a listing, when the ⋮ opens it.
- **Listings** show one status at a time behind the header's Published,
  Draft and Closed tabs (the six queues sit in the ⋮ after them), Published first, each tab with its count for the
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
  the same row for the events' own list (`events.md`). They keep the order
  they have on a listing's page. Move up and
  Move down are in a row's right-click menu and its ⋮. New section never
  greys out: at twelve sections it opens and says "A site can have 12
  sections. Delete one to add another."
- **Featured plans** say how many spots are taken: "2 of 3 spots taken" for a
  plan selling one category's spots, counting checkouts that are still open,
  or how many placements run on a plan with no limit.
- **Placements** ending within seven days are tinted amber and come first.
- **Outreach** ticks survive paging. Sending to more than 50 owners goes out
  in groups of 50, one after another, and a refused group says how many went
  before it.
- **Rows open at once.** Listings, Guides and Saved lists read a record
  while the pointer is on its way to the row, so the right panel has nothing
  to wait for. The other rows already hold their records.

## The right panel

Every record opens in the shell's `RecordFrame`: its icon or photo, its name
and one line, its ⋮, and the collapse button. There is no ×. A first visit
opens the first row, and after that the dashboard remembers the record.

- **A listing or guide stays open** when it is not on the page in view: one
  opened from a link in another row, one past the first page or under
  another tab, and one an edit has just moved out of the list (set to Closed,
  or renamed away from the search). A new search, filter, sort, tab or
  page that leaves it out opens the first row; deleting it does too. The
  queue rows draw their record from the list, so there the first row opens
  whenever the open one is not in it.
- **A bulk change reaches the open listing.** Publish, Unpublish or Set a
  category on ticked rows that include the open listing reads its record
  again, so the next edit cannot save the old values back.

- **Records save themselves.** A listing, category, custom section, guide,
  plan or saved list saves 700ms after the last change, or at once when
  another record opens. The footer says Saving or Saved. A field the server
  would refuse (an empty name, a rating that is not a number, half a map pin)
  holds the save, and the footer says which field to fix. Leaving the record
  then says its last changes were not saved. An address part
  saves when its box is left, never mid-word, because it moves the public
  page.
- **The record ⋮** has a General tab of grouped rows, then actions, then the
  red one under a line.
- **A listing's ⋮ holds every field of the listing** (Tyler, 24 Nov 2026:
  "for the listings, move all the blocks into the 3 dot dropdown except this 3
  blocks"), the way an event's ⋮ does:
  - **General** has four kinds of grey rows. The listing: Title, Address
    part, Search description, Rating, Featured photo, Categories and Primary
    category. Where it is: Street address and Map pin. Then one list per
    section of the site's own fields. Publishing: Status and Display order.
    A row shows its value, and pressing it opens a small box with the field.
    A rating that is not a number, or half a map pin, shows in red on its row.
  - **Photos, Hours, Links and Write-up** are tabs of their own, because they
    are lists and a long text, not single values. Links holds the menu links
    and the social profiles.
  - **The menu is 26rem wide**, so its five tabs sit on one row. Inside it,
    a link's parts and a day's two times lay out by the menu's own width,
    never the screen's.
- **The footer** holds the record's state and its main button: Publish or
  Unpublish, Approve or Reject, Mark fixed or Dismiss, Put on sale, Send
  invitation.
- **A listing's panel holds only three cards of facts about it**, each
  opening its own record:
  - Owner, reports and saves: who looks after it, any waiting claim, its
    open reports, and how many people saved it.
  - Views: the last 7 days, 30 days, year and all time.
  - Where it appears: the guides it is in, its upcoming events and its live
    deals. An event shows its own day, "Tue, Nov 24", read as a calendar
    day; until 24 Nov 2026 it read as midnight in London and showed the day
    before in Toronto.
  - Long free text in a card, such as why a placement was revoked or the
    link a claimant gave, wraps under its label in full instead of being cut
    off. The claimant's link opens in a new tab when it is a web address,
    and so does a submission's Website (`ProofLink` in `section-parts.tsx`).
    Anything that is not a web address stays plain text.
- **A search that empties a queue says so.** Needs work, Duplicates, Outreach
  and Placements show "No match. Clear the search to see them here." on the
  right when the search left nothing, instead of claiming the site has none.
- **Every capped box counts its letters** beside its label: a listing's,
  guide's, deal's and event's title (200), a deal's headline, an event's
  place name and street address, and its tickets link. The box stops at the
  cap, which is the same number the server checks.
- **A Featured plan marks the box that stops it saving.** The footer says
  "Fix the price to save", and the Price box turns red. A bad Priority reads
  "Not a priority" in red on its ⋮ row, and its box is marked too. A plan's
  "For" (Listings or Events) is fixed once it is made, so the ⋮ shows it as
  a plain line, not a row to press.
- **A saved list's addresses are cut short** with "…" so a long one never
  pushes the name out. The Duplicates row's address column stops at the same
  kind of width. The × beside a listing in a saved list, a guide, a deal's
  claims and an event's sign-ups is one size everywhere.
- **A category's ⋮ holds its fields** (Tyler, 24 Nov 2026: "for categories.
  move this into the 3 dot dropdown"). Its General tab is one grey list, The
  category: Name, Address part, Page description, Search description, Photo
  and Sits under. Then New category under it, Duplicate and Delete.
- **Sits under opens a search box over the categories**, which scroll in a
  ScrollArea rather than the browser's own bar (Tyler, 24 Nov 2026: "this
  should use areascroll"). The tree shows by indent, typing narrows it to
  the matches, and Enter picks the first. It is `PickSearchRow` in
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
  says now, then what they asked for.
- **Links never leave the dashboard.** A claim, report, placement or saved
  list opens its listing on the Listings row. Events and deals open on their
  own admin pages, which are not part of Listings.
- **A new record** starts from a small New … dropdown under its button, then
  opens on the right.

## Overview

Two panels, the left page and the widgets, with no right panel. The widgets
are what used to sit above or beside the old tables:

- Featured income, Running placements and Plans offered, from the Featured
  page's three cards.
- Most saved listings, from the Saves page. A row opens the listing.
- Send history, from the Outreach page. A row opens that listing on the
  Outreach row.

## Why it draws in the browser only

The route has `ssr: false`. Drawn on the server, the shell's three-panel
frame has no Settings → Styling to read, so it drew the side panels at other
widths than the browser did, and React refused to patch the difference.

## Checking it

1. Open `http://localhost:3015/admin/listings`. The left page shows the
   Dashboards, Needs you and Categories blocks, and the first listing opens on
   the right.
2. Change a listing's search description and wait a second. The footer says
   Saved. Reload and the change is still there.
3. Right-click a listing row. The menu shows Mass select, Duplicate and
   Delete.
4. Open the ⋮ after Closed in the Listings header and pick Submissions.
   Waiting submissions show, with amber chips from three days, and
   "Submissions" sits beside the ⋮ with the line under it.
5. Open `http://localhost:3015/admin/listing-claims`. It lands on the Claims
   row.
