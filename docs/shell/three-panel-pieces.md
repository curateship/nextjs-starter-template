# The pieces of a three-panel dashboard

Tyler, 31 Dec 2026: "We need all 3 panels dashboard to share the Ui so one
change for one changes for all". A dashboard hands over its records, its words and
what can be done to them. The shell draws everything else, so a change to one
piece reaches every dashboard.

- **Files:** `src/components/shared/three-panel/`, unless a line says otherwise.
- **A whole dashboard to read first:** Directory's Jobs, the smallest one that uses
  every piece: `apps/directory/src/components/jobs/jobs-dashboard/jobs-dashboard.tsx`
  and `sections/jobs-section.tsx`.
- **Who uses them:** Directory's eight content dashboards and Content's two, Projects
  and Anti Detect, use all of them. Admin,
  the CRM and Automations share the left panel, the Dashboards block, the tables,
  the footer and the dropdowns, and keep frames of their own.
- **How the panels size, fold and remember:** `three-column-dashboards.md`.
- **How a dropdown behaves:** `apps/shell/workspace/docs/ui/dropdowns-that-replaced-windows.md`.
- **Building one:** the skill `.agents/skills/Design/admin-3-panel-design/SKILL.md`.

## Which piece draws what

| Part of the dashboard | Piece | File |
| --- | --- | --- |
| The three panels, the rows, where you were last time | `useDashboard`, `ThreePanelDashboard` | `dashboard.tsx` |
| Left panel: header, +, ⋮, page and cover | `DashboardPagePanel`, drawn by the frame | `page-panel.tsx` |
| The Dashboards block | `dashboardsBlock` | `dashboards-block.tsx` |
| A list: header, table, pages, right-click | `useRecordsList`, `RecordsList` | `records-list.tsx` |
| A list shown as cards | `grid` on `RecordsList`, `useListLayout`, `ListCards`, `ListLayoutSwitch` | `list-cards.tsx` |
| A double click that goes into a record | `onEnter` on `RecordsList`, `EnterOnDoubleClick` | `enter-on-double-click.tsx` |
| Tabs of a list | `DashboardTabs`; `ListTabs` when more lists belong under it | `shared/dashboard-tabs.tsx`, `list-tabs.tsx` |
| The New button and its questions | `NewRecord`, `NewText`, `NewChoice`, `NewQuestion` | `new-record.tsx` |
| What can be done to a record | `useRecordWork`, `pageAction`, `publishAction`, `duplicateAction`, `moveActions`, `deleteAction` | `record-actions.tsx` |
| Changes to many records | `list.ask`, `list.change`, `list.deleteMany` | `records-list.tsx` |
| The open record | `RecordFrame`, `RecordDetails`, `PanelCard` | `crm/record-frame.tsx`, `shared/` |
| Tabs in its Details, or in a second block | `tabs` on `RecordDetails`, `RecordTabs` | `shared/record-tabs.tsx` |
| The dot after its name | `status` on `RecordFrame`, `RecordNotice` | `shared/record-status.tsx` |
| Its fields, which fit the narrowest panel by themselves | the rows in `property-rows.tsx`, `PropertyTextRow` | `shared/` |
| Its buttons and ⋮ | `RecordFooter` | `shared/record-footer.tsx` |
| A field changed in the table | `ChoiceCell`, `DayCell`, `TextCell`, `FormCell`, `BoxCell`, `LinkCell`, `NoneCell`, `MissingCell` | `shared/table-cells.tsx` |
| A setting in the left ⋮ | `MenuSwitchRow`, `MenuChoiceRow`, `MenuBoxRow`, `MenuActionRow`, `SettingView` | `shared/notes/menu-views.tsx`, `setting-view.tsx` |
| Things sent in that wait for an answer | `useRequests`, `RequestsList`, `RequestRecord` | `requests-list.tsx` |
| The note that goes with an answer | `useKeptNotes`, `NoteBackCard`, `answerActions` | `request-answer.tsx` |
| Somebody who used a form on the site | `VisitorRecord`, `emailAction` | `visitor-record.tsx`, `email-them.tsx` |
| Overview | `DashboardOverview`, `NumberCard`, `NeedsYouCard`, `OverviewList` | `overview.tsx`, `number-card.tsx` |
| A big window over the dashboard | `BigWindow` | `shared/big-window.tsx` |
| Saving while somebody types | `useFormAutoSave`, `PropertySaveRow` | `lib/hooks/use-auto-save.ts`, `shared/property-rows.tsx` |

## The left panel

- **Header:** the button that hides the panel, the dashboard's name, a + that adds a
  record, and the ⋮. When the name and the + don't both fit, the + becomes the first
  row of the ⋮.
- **The left page on the first paint** (`seed`): a route that reads the page itself hands it
  to `useDashboard`, so the panel is drawn whole at once, also for somebody who was never
  here. It is read again behind it. Without it, the panel shows the last visit's copy.
- **The ⋮ is the same everywhere.** Its Settings tab holds the cover photo, whose view also
  has "Use on every dashboard", then the dashboard's own rows (`settings`) and
  any toggle of its own (`settingsToggles`), and Lock blocks at the foot. Widgets, always
  the last tab, holds Overview's layout. A dashboard's own `tabs` go between the two.
- **The ⋮ is never taller than the room on screen.** Its list scrolls, and the tabs and
  the row at its foot, such as Lock blocks, stay put.
- **Each row has an icon.** `icon` can't be left out of a menu row.
- **A setting's row says its answer** beside its name. On or off flips right there, one short
  box drops under the row, and several boxes about one thing open a view (`SettingView`).
- **`?setting=` in the address opens one row,** through `MenuViewsContext`. An app's page that left
  Settings forwards there with `settings.moved` in its `options.ts`.
- **A form in it has the same toggles.** `MenuBand` with `form` gives boxes more room than
  rows need, and `openWhen` opens a folded one that holds a wrong box.
- **Nothing in it leaves it** (Tyler, 31 Dec 2026: "Never put direct redirect links in this
  3 dot dropdown"). A row with a few choices drops them at its right edge
  (`MenuChoiceRow`), and one with a lot in it, such as the cover photo, opens in the same
  box under a back arrow (Tyler, 1 Jan 2027: "Those are reserved for settings with a lot
  of options").
- **The Dashboards block** has a row for each list and its count. Its ⋮ hides rows
  and drags them into order for the whole site. Overview is never hidden.
- **A click on the row already showing** does nothing, unless the dashboard passes
  `onRepick`, such as to go back from something that took the list's place.
- **A block that is on the page but not drawn now** is named in `hiddenBlocks`, such as
  Content's Commenting while no project comments. It keeps its place for when it is drawn
  again. Move up and Move down go past it, and the block before it has the last block's line.
- **The last block has one line under it,** folded or open (Tyler, 1 Jan 2027: "Theres no
  bottom border for the last block").
- **The name on the narrow tabs is Menu,** so it never repeats the middle's name.
- **Every dashboard drawn by this frame shares one saved width** for each side panel. One
  that kept widths of its own before it moved here hands them over as `layoutKeys`.
- **With no signal** a dashboard passes `readOnly`. The ⋮ and the + go, no block can be
  moved or deleted, and the page only reads.
- **Words whose save was refused** can be held by the app (`held`, a `HeldWords`). The panel
  draws the held ones, and moving or deleting a block on a locked page keeps them.
- **`countOverview={false}`** leaves out the number beside Overview, where it would read as
  a number of records.
- **A list that reads itself** calls `dash.setCounts` with the number it knows, such as after a
  record is added. The row in the Dashboards block is then right before the next read.

## A list

- **Header, left to right:** the tabs or the list's name, "N selected" while rows are
  ticked, the search, Select, Filter, then New.
- **Tabs that don't fit** go into a ⋮ after them. That ⋮ lists every tab, and
  dragging one above the line makes it a tab, for the whole site. A tab from below
  the line is drawn while it shows, so the header still says where you are.
  A dashboard whose left rows each have tabs of their own, such as Flowfly, keeps one
  order for each row.
- **Select is left out while the list has no records at all.** A search that finds none
  keeps it, so the header holds still.
- **The search box says "Search"** when its whole words don't fit.
- **The ⋮ at the end of the headings** hides, shows and drags columns (Tyler,
  31 Dec 2026: "Every table should have a 3 dot dropdown here to hide/unhide and
  rearrange cols").
  - It is saved for the whole site, under the table's `name`. That name is never
    changed, or every site's choice is lost.
  - A dashboard that members use as well goes inside an `ArrangedHereProvider`
    (`shared/table-columns.tsx`). Its columns, and the footer buttons of its records, are
    then kept for each person in their own browser, because only an admin can save
    for the whole site. Its `storageKey` names the person and the site.
  - The name column is always first and can't be hidden.
  - Hiding the column the list is sorted by puts the list back in its usual order.
  - A column with no room keeps its tick and says "Needs more room".
  - A row must draw one cell for each column, in the same order. In development the
    console says when one doesn't.
- **The × after a sorted heading's arrow** clears the sort (Tyler, 1 Jan 2027: "There is no
  way to clear the sorting to go back to the default view"). It shows only while the list is
  out of its usual order, which each list names in `usualSort`. A list that sorts and leaves
  it out has no ×, so a merge has to add it to an app's own lists.
- **A row's icons, its right-click menu and the record's footer** take the same list
  of actions, so they never offer different things. On a phone the icons hide,
  and the actions are in the open record's ⋮.
- **Headings across the table** (`groups`) can each hold more headings, one step in, such as
  the cities of a country. With `repeats`, a row stands under every heading that
  takes it.
- **Something else in the table's place** is `body`, such as the same rows as pictures or on
  a map. The header stays, and a right-click opens the same menu through `list.setMenuAt`.
- **A record with a page of its own** passes `onOpenAgain`, what a click on the row already
  open does. The first click always shows the record: behind a shut right panel, or on
  a phone, it takes one more.
- **`rowButtons={false}`** leaves out the icons at a row's end.
- **The keyboard:** Tab stops once in the list. Up and down move between rows, and
  Enter opens one.
- **Shift and a click** while Select is on ticks every row in between.
- **After a change to many,** what couldn't be changed stays ticked, and the message
  names each one with its reason. After Delete, the row below opens.
- **A search or filter that finds nothing** says so, with Clear filters, in the list
  and in the right panel.
- **Headings that stay folded.** A folded heading opens again on the next visit, unless
  the dashboard keeps the folds itself and passes them (`folds`). It then hands
  `useRecordsList` the rows in sight (`shownIds`, from `shownRowIds`), so a folded row
  is never the one that opens first. A list with `repeats` tells `shownRowIds` so too.
  `useRememberedFolds` (`lib/hooks/use-remembered-folds.ts`) keeps them in the browser.
- **A column that holds a value** is given `change` or a cell of its own, and `why` for a row
  whose value can't change. `narrow` marks the one that stands under the name on a phone.
- **The line under a name** goes while the column that says the same shows (`lineFor`).
- **Something beside the table** (`around`), such as the month over Dating's dates. It is
  handed the table and draws it, so a handle between the two can be dragged.

## The open record's header

- **What it starts with** (`avatar`): initials in a circle, an icon with none, or the
  person's own picture at the same 32px (`{ picture }`).
- **Tabs** (`tabs`) are a row of their own under the header, for a record with more than
  one page. The body is the page picked. Without them there is no row.

- **A name that is cut** says the whole of itself when it is pointed at.

## The open record's Details, with tabs

Tyler, 1 Jan 2027: "Combine relevant blocks into one big block with horizontal tabs".
`RecordDetails` takes `tabs`, each with a `key`, a `name` and its `lines`. Without them it
takes its lines as children, as before. A second block about one thing, such as an idea's
Analysis, is a `RecordTabs` with its own icon and title.

- **Three tabs at most, 20px apart** (Tyler, the same day: "max 3 tabs, the extras should find a
  new location", "Tabs too close together"). `RecordTabList` fails the type check on a fourth.
- **One tab's lines show at a time.** The heading still folds the whole block.
- **A tab with no `lines` isn't drawn,** so a record passes `null` for what it has nothing
  for. With one tab left there is no row of tabs.
- **Tabs that don't fit** are in a ⋮ after the others. None is cut in half, and the one
  showing always has its place in the row.
- **The tab picked last** is kept in this browser under the block's `storageId`, so every
  record of that kind opens on it. A record without that tab shows its first one. A
  `key` is never renamed.
- **`openWhen` on a tab** opens it, and the block, when a line inside stops the save.
- **Every tab stays drawn, hidden,** so a `RecordNotice` in one still turns the dot orange.
  A click on the reason opens its tab.
- **The keyboard:** Tab stops once on the row. Left and right move, and go on to the ⋮.
- **The row is always underlined,** whatever the site's own tabs look like.

## The open record's footer

- **A button squeezed to an icon** says its name when it is pointed at.

## What a list can ask for

Each is off unless the list asks, so a dashboard that doesn't is unchanged.

- **Cards (`grid`).** The Grid and List icons sit in the header. The choice is kept in
  this browser under the list's own key (`useListLayout`), which is never renamed.
  - The list hands over what a card shows. The box round it, its tick, the open
    mark, the right-click menu, folding groups and pages are the shell's, and work the same
    as on rows. The arrow keys move between cards in all four directions.
  - `picture` is for a card whose picture does something of its own, such as play a video.
- **A way in (`onEnter`).** One click opens the record on the right. A double click, a click
  on the row already open, or Enter on it goes to the record's own page.
  - While Select is on, a click only ticks.
  - With the right panel shut, a click opens the panel first.
- **More icons on a row (`rowIcons`).** Copy stands before the bin as it is. A list names
  other actions by their `tick`.
- **Something in place of the rows (`instead`),** such as a board of the same records.
  Select and the pages go while it shows. Where the same rows are drawn another way and can
  still be ticked, such as on a map, it is `body`, which keeps Select.
- **A line under the header (`notice`)** about the whole list: why nothing new comes in.
- **No record opened on arrival (`openFirst: false`),** for a list whose right panel shows
  something of its own until a row is clicked.
- **Its own sort (`onSortReset`).** When the sorted column is hidden, the sort is taken
  out of the address. A list that keeps its sort elsewhere says how to reset it.
- **The bare page (`bare` and `hasRight` in its `place`),** for a middle that draws its own
  panels and has no record beside it, such as a flow's builder.

## The list's header on a phone

- **Two rows at most.** The name or the tabs are on the first, and the search box is on the
  second. The buttons go beside whichever has room.
- **`data-new-on-top`** on something in the header's tabs puts New and the ⋮ beside the name,
  and every other button beside the search box. It is for a header with more than three
  buttons whose name would otherwise be pushed out. Content's project pages use it.

## Dropdowns

- **On a phone** every dropdown and popover keeps 8px from the edge of the screen.
- **Clear in Filter** shows only while a filter is on.

## New

- **The questions drop from the button.** What is typed stays after a click outside,
  and goes once the record is made.
- **Create with an answer missing** marks the box, says why under it and puts the
  cursor there. Nothing is marked before that.
- **The record opens** as soon as it is made.

## Things sent in

- **One list, one record and one footer** for everything that waits for a yes or
  no: submissions, claims, changes, reports, tips.
- **A list opens on the ones waiting,** and says how long each has. From three days it is
  orange. Status in Filter shows the answered ones.
- **Approve is one at a time,** read first. Select offers only the other answer.
- **Reject and Approve have no eye in the ⋮,** so they can't be hidden.
- **A note being written stays with its request** when another row is opened, until
  that request is answered.
- **An answer whose email didn't go** is still saved, and an orange message says the
  person wasn't reached.

## Somebody who used a form

- **Email them** writes from the site's own address, and the conversation is kept in
  the CRM's Inbox. It waits 10 seconds before it goes, with Undo. A site with no
  address for mail to arrive at opens the admin's mail app instead.
- **The Email line in Details** always opens the mail app.

## Overview

- **How a widget counts is behind an "i"** after its title, never a line under its figures.
  It is the `tip` of the widget in the dashboard's list (`WidgetChoice`).
- **A number card is a button** that opens the list it counts. Without a list behind
  it, it isn't one.
- **"See all" stays in sight** while a widget's rows scroll.
- **Number cards start short,** a quarter of the height, only on a site that never
  arranged its Overview.
- **A widget's id is saved** in every site's layout, so only its title is ever changed.

## The big window

`BigWindow` is the frame for a window that fills most of the page. Only windows Tyler
asked for use it: Directory's window for writing a post, and Trade's list of trades
beside a chart.

- **It draws** the header with the name, its dot, one grey line and the ×, up to three
  columns, and a footer.
- **The side columns** are `left` and `right`. Each needs a `label` for screen readers.
- **On a phone** `narrowShows` picks the one column that shows. The dashboard draws the
  button that switches.
- **Escape and the ×** put the keyboard back on what opened it. Tell it with `.focus()`
  when that thing doesn't take the keyboard on a click.

## Rules for using them

- **Never draw a second one.** No `ThreePanels`, `CrmTable`, ⋮ or window in a
  dashboard's own file. A big window is a `BigWindow`. Directory has a test that fails and names the file:
  `src/components/directory/dashboards-share-their-ui.test.ts`. Content's is
  `src/components/content-app/dashboards-share-their-ui.test.ts`.
- **A gap in a piece is fixed in the shell,** so every dashboard gets it.
- **Never rename** a table's `name`, an action's `tick`, a card's `storageId`, a
  widget's id, or a block's `node` and `kind`. Each is saved for a site or in a
  browser.
