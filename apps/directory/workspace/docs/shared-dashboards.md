# What Directory's dashboards share

Listings, Events, Jobs, Posts, Real estate, People, City tracker and Newsletters
are eight three-panel dashboards drawn from one set of pieces (Tyler, 31 Dec 2026:
"We need all 3 panels dashboard to share the Ui so one change for one changes for
all"). This file says what is the same in all of them. Each dashboard's own doc
says only what is its own.

The pieces are the shell's, and `docs/shell/three-panel-pieces.md` in the repo says
which piece draws what. What knows about listings, types or featured spots stays in
Directory, in `src/components/directory/`.

## The left panel

- **The same ⋮ in each:** a Settings tab and a Widgets tab. Settings has
  every setting the dashboard is about, and the cover photo (`dashboard-settings.md`). Cover
  photo opens the pictures with "Use on
  every dashboard" under them, which puts that cover on all eight.
- **Nothing in the ⋮ leaves it** (Tyler, 31 Dec 2026: "Never put direct redirect links in
  this 3 dot dropdown"). Since 1 Jan 2027 the settings themselves are in it, and the
  Settings page has none of this app's.
- **Plans** is a toggle in Settings on Listings, Events, Real estate and People:
  the plans that feature what the dashboard lists, then New plan.
- **Types are a row on the left:** Listing types, Post types, Job types, Property
  types, Place types and People's Roles.
- **The rows on the left:**

| Dashboard | Rows |
| --- | --- |
| Listings | Overview, Listings, Categories, Listing types, Fields, Invitations |
| Events | Overview, Events, Festivals, Sign-ups, Fields |
| Jobs | Overview, Jobs, Applications, Job types, Fields |
| Posts | Overview, Posts, Series, Templates, Post types, Fields |
| Real estate | Overview, Properties, Messages, Property types, Fields |
| People | Overview, People, Roles, Fields |
| City tracker | Overview, Places, Place types, Fields |
| Newsletters | Overview, Newsletters, Subscribers |

- **There are no Needs you, Kinds or Categories blocks** (Tyler, 31 Dec 2026: "We
  need to remove all the needs you block. That should be moved into a tab in the
  middle panel"). A saved panel that had one opens without it. Categories and
  types are picked in Filter.
- **Where it is kept:** a page, its arranged rows and tabs, and Overview's layout, one
  row per site in a table per dashboard. One file reads and saves all eight:
  `src/server/directory/dashboard-pages.ts`. What each may hold is in
  `src/lib/directory/dashboards.ts`.

## Needs you

- **It is a tab beside the first one,** on all eight, and lists everything that waits for the
  admin, of every kind together, the longest wait first. A row opens on the right
  with its own Approve and Reject.
- **Its number counts only what waits for the admin.** A job that waits for its owner to
  pay is listed under a heading of its own and isn't counted.
- **Each thing in it is answered one at a time.** On Jobs and Real estate, Select there only
  deletes. Listings, People and City tracker have no Select there, and rejecting several at
  once is on each kind's own list. Posts keeps its whole Select, because what waits there is the site's own
  posts.
- **Events' tab** has the events people suggested. Until 1 Jan 2027 they were on a page of
  their own, and its address, `/admin/event-submissions`, opens the tab.
- **The admin's page at `/my/site` shows all eight numbers.** It asks the same function
  each tab asks (`src/server/my-dashboard/site-summary.ts`), so a tab that counts
  differently has to change in both (`front-dashboards.md`).
- **Newsletters' tab** lists what to check in drafts instead. A row opens the draft.

## The open record

- **Details is first.** Every field is a line in it, changed right there.
  Status is near its top, Changes ("Saved") is its last line, and photos sit under it.
- **Lines that belong together are a tab of Details** once there are three (Tyler,
  1 Jan 2027: "Combine relevant blocks into one big block with horizontal tabs"). The
  first tab is General, and a block has three tabs at most. Until that day each was a
  card of its own after Details. The row of tabs follows Settings → Styling → Dashboard
  tabs, and the tab picked last is kept in the browser for that kind of record.

| Record | Its tabs after General |
| --- | --- |
| Listing | Visit, Page. Contact is a small heading in Visit, since a fourth tab has no place |
| Event | When, Page |
| Festival, category, place | Page |
| Job | Work, Applying |
| Property | Rooms, Page. Renting is a small heading in Rooms, and Contact and Visitors are in Page |
| Post | Cover |
| Deal | When, Page |
| Person | Contact, Page |

- **A property's Visitors heading is left out with fewer than three lines today**, and those
  lines are in General. One sent in by the public form has no Contact heading, and its
  lines are in General too. `real-estate-dashboard.md` has the rest.
- **The dot after the name is the record's status:** green while it is up, grey for a
  draft or an ended one. It is orange while something needs a look. A click on it says the
  status and what needs a look, with any button for it.
- **None is grey, Missing is orange.** Missing is only for what a published record
  should have. The dot's words name everything missing.
- **It saves while you type.** A field that can't be saved turns red and Changes
  says why. A record with a red field can't be published or closed until it's fixed.
- **The footer** has Page, the record's main button, and the ⋮. The ⋮ has an eye for each
  button, kept for the whole site. Page opens the public page in a new tab; a
  draft's says it has none.
- **Views** is the last card, folded until it's opened. A record that waits for an
  answer has no Views card.
- **The words are the same everywhere:** Description for the long text, Summary for
  the short one, Page address, Fields, Type. The saved names behind them have not
  changed.
- **A click on a photo** opens its settings, with "Change the photo" under them where
  a photo has settings, on City tracker and People.

## The tables

- **A value that can change is changed in the table** (Tyler, 1 Jan 2027: "All tables col value
  should be editable"). `values-in-tables.md` says which, in every list.
- **Statuses are words in a soft colour,** the same on all eight.
- **The line under a name** says something the columns don't, and goes while a column says the
  same.
- **A day is written one way,** "Dec 14, 2026". An event's keeps its weekday and its hour.
- **A sorted heading has an × that puts the list back in its usual order,** whenever the
  list is in any other. A list with one fixed order, such as Newsletters' Needs you, has none.

## Duplicating

- **A copy is a draft** named "Bar (copy)". Where two can't share a name, the second
  is "Bar (copy 2)". A person's copy has "(copy)" after the last name.
  `src/lib/directory/copy-name.ts`.

## Featured

- **Featured listings, events, properties and people** are one list and one record in
  `src/components/directory/featured/`. Each opens on the spots running now, the
  ones ending first on top, and orange in the last week. "Ended ones too" in Filter
  shows the rest.
- **The button is "End the spot"** in all four, and Select can end several. It gives
  no refund and emails nobody. The question says nothing is refunded.
- **Prices name their currency:** "$40 CAD" (`src/lib/directory/named-money.ts`). A
  property's price and a job's pay have none, because no currency is saved with
  them.

## Types

- **Types, kinds and roles** are one list and one record in
  `src/components/directory/types/`: an icon on a colour, a name that saves while you type,
  the order dragged by the grip, Duplicate and Delete. Only a place type picks its own icon.

## What only opens as a window

- **The big window for writing a post,** which Tyler kept. Its frame is the shell's
  `BigWindow`, which Trade uses too.
- **Sending a newsletter and importing contacts** are the shell's own windows, shared
  with the CRM.

## Keeping it this way

`src/components/directory/dashboards-share-their-ui.test.ts` fails, and names the file, when a
dashboard draws its own panels, table, ⋮, footer or window. Use the shared piece,
or change it in the shell for everybody. Add an exception only for something Tyler
asked to keep.
