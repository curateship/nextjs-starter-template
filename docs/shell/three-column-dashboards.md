# Three-column dashboard pieces

The UI standard's "Three-column dashboards" section says what every
three-column dashboard looks like. This file says where the shell's pieces for
it are, so a screen is built from them rather than copied from Project. They
moved into the shell on 19 Oct 2026 for the Contacts dashboard, the first shell
screen built this way, and every active app has them.

All of them are in `src/components/shared/`.

- **`three-panels.tsx`, `ThreePanels`.** The layout: left 10%, middle 78%,
  right 12% (Tyler, 9 Nov 2026: "default 14% on left and 16% on right", then
  "Set left side panel narrowest default to 10%"; 10 Nov 2026: "the right
  panel width 16px is default. Make default 12px", meaning the 16%; both
  sides 16% before 9 Nov). Each side's default is also the narrowest it drags to,
  as Tyler has wanted since 31 Oct 2026 ("The default width needs to be the
  narrowest width the panel have"; 9 Nov: "cannot go lower than that").
  Admin → Styling → Side panels can open them wider, up to 36%
  each (Tyler, 9 Nov 2026; the app's `workspace/docs/settings/side-panel-widths.md`).
  The settings save accepts the same 12% floor for the right width
  (`src/lib/api/shell-settings.ts`). Until 11 Nov 2026 it still said 16%, so
  every Styling save with the right width at 12 to 15% was refused with a raw
  "too_small" message.
  Once on screen, the side panels keep their width in pixels. Folding the
  left menu, or a window getting wider or narrower, changes only the middle
  (Tyler, 16 Nov 2026: "when i collapse the sidebar. The left panel changes
  the width I set it as, it expands about 10%"). Before, each side kept its
  share of the frame, so folding the menu grew the left panel from 149 to 163
  pixels on a 1440-wide window. A dragged width is saved with the frame's
  width at the time and comes back as the same pixels whatever the menu is
  doing (`inPixelsOf` in `src/lib/layout/panel-layout.ts`). Without that, a
  width saved with the menu folded came back narrower, a little more on each
  reload. The narrowest and widest a side panel drags to are shares of the
  frame as measured when the dashboard opens, and again only when the window
  itself is resized (`useSideSizeBasis` in `three-panels.tsx`). As plain
  shares they grew with the frame when the menu folded, so a panel at its
  narrowest was still pushed from 124 to 136 pixels and stayed there (Tyler,
  same day: "it still does it but less").
  A side panel drags shut, comes back from a tab on the middle
  panel's edge, and a double-click on blank space toggles it. Folding or
  opening slides over 240ms (`usePanelFold` in `src/lib/layout/panel-collapse.ts`,
  used by `ThreePanels` and the page and automation editors), rather than
  snapping and jumping again a frame later as the gap closed (Tyler, 11 Nov
  2026: "make it smooth"); a dragged divider still follows the pointer at once.
  Widths are kept
  in the browser under a key listed in `panelLayoutKey`
  (`src/lib/layout/panel-layout.ts`). Under 1280px one panel shows at a time
  under a row of pills, and all three stay mounted. From 1000 to 1280px, a tablet on
  its side, the list and a 320px right panel show together, and the left one is behind
  the other pill (31 Dec 2026). A dashboard whose clicks depend on whether the
  open record is on screen asks `recordShowsBesideList()`
  (`src/lib/layout/wide-screen.ts`) when the click comes, and never keeps the
  1000 of its own. Travel's Trips does, so a click on the trip already open goes
  to its page where the trip shows beside the list. Crossing 1280px draws the
  panels again from the start, so `useWideScreen`
  (`src/lib/layout/wide-screen.ts`) holds its answer while anything is full
  screen: a video in a narrow window made the page as wide as the screen, was
  thrown away with its panel, and full screen ended at once (Tyler, 28 Dec
  2026: "this wont open fullscreen"). The width is remembered in a cookie, which
  the first part of the page to measure the window rewrites. A part that starts
  later begins with the cookie as the server read it, or a phone's first visit
  would draw the page twice. `showRightFor` switches a
  narrow screen to the right panel when a record opens; `showMiddleFor` does
  the same for the middle. Leaving `right` out makes two panels, the middle
  taking the right one's room, and `middle.bare` draws the middle with no
  card, its content straight on the page (Admin's Overview, 8 Nov 2026). A
  screen that switches between two and three panels keeps a layout key for
  each. `reopenInHeader` takes away the knobs on the middle's edge;
  the middle's header then draws `PanelReopenButton`s (Lucide's
  PanelLeftDashed first, PanelRightDashed last), which show only while that
  side is shut (Admin, 8 Nov 2026, then the CRM). `CrmListHeader`'s `end`
  slot holds the right one. `MiddleHeading` draws the left one, then a
  section's icon and name, and `middleGutterClassName` sets the middle's
  24px left and right on its header and table, both in `three-panels.tsx`.
  A price chart's cells are left out: the chart library draws inside a
  table of its own, and padding it moved the candles 24px right of the
  arrows drawn over them (Tyler, 11 Nov 2026: "the arrow is floating outside
  of its trade candle").
- **A record clicked in the middle opens a shut right panel** (Tyler, 27 Dec
  2026: "if the right panel is collapsed and I click on the middle table item
  then the right panel should open up and not stay hidden. This is a problem
  for shell and all apps"). It opens for another record and for the one
  already open. `useRightPanelOpens` in `src/lib/layout/right-panel-opens.ts`
  does it for `ThreePanels`, and for the frames Project and Content keep of
  their own; Trade's trading page has its own `showDetails`.
  - It stays shut for a record nobody clicked: the one in the address on a
    reload, and the first row a dashboard opens by itself. It also stays shut
    for a row's other buttons, for a click that ticks the row, and for a row
    that goes to a page of its own.
  - A click on the open record changes nothing in the address, so the frame
    finds it by its mark. A list of an app's own sets `aria-current="true"` on
    the open row or card, only while a click on it opens something. A cog, or
    a name drawn as a button inside the row, also gets `{...SHOWS_RECORD}`,
    and a row whose click ticks it gets `{...TICKS_ROW}`. `CrmTableRow` does
    all three.
  - A list whose second click goes into the record shows a shut panel first
    (Travel's trips and Content's drafts). It asks `useShutRightPanel()`,
    which is what opens the panel while it is shut and null otherwise. Only
    something drawn inside the frame can ask: in the component that draws the
    frame the answer is always null.
  - What the frame can't hear, such as a line on Content's walks map, calls
    what `useShutRightPanel()` returns.
  - The panel opening narrows the middle, so the second click of a double
    click can land on another row or card. A list that takes a double click
    remembers what the first click landed on (`TaskRenameArea` in Project,
    `EnterOnDoubleClick` in `shared/three-panel/`, which `RecordsList` uses for
    `onEnter`).
- **One frame for a dashboard of sections.** The Admin dashboard and the CRM
  each keep one `ThreePanels` while their section changes; a section draws
  its middle in place, its record into a spot in the right panel through a
  portal, and tells the frame its rows, so the left page and its ⋮ never
  draw again on a switch (`TabPanels` in `admin-dashboard.tsx`,
  `crm-frame.tsx`). `place.section` names the section showing, so
  `useDashboardPlace` treats each new one as an arrival and opens its first
  row, as it did when each section had a frame of its own.
- **`SidePanelCollapseButton`, in `three-panels.tsx`.** The collapse button at
  a side panel header's outer edge (the Admin 3 panel design; Tyler, 7 Nov
  2026: "add a collasible icon here to collapse the left panel"). Put it
  first in the left header and last in the right one, after the icon that folds
  every section (`RecordCollapseAllButton`, `collapse-all.tsx`). It shuts the panel the
  way a double-click on blank space does. It draws nothing under 1280px,
  where no panel can be hidden.
- **`SideTogglesProvider`, in `three-panels.tsx`.** For an app whose screen
  keeps a three-panel frame of its own, such as Project's
  (`apps/project/src/components/project/three-panels.tsx`, which has a
  phone tab more and a remembered task instead of `place`). The frame
  provides each side's press and whether it is shut, and the two buttons
  above then work in it unchanged, so the app never redraws them (9 Nov
  2026, Project's shell look).
- **`ThreePanels`' `place`, read by `useDashboardPlace`
  (`src/lib/layout/dashboard-place.ts`).** Required. It takes a key from
  `panelLayoutKey` named `…Place`, the route's own `useSearch()`, and the ids
  of the list's rows as shown. Arriving at the bare address, it puts back the
  address this dashboard last had in this browser, kept per person and per
  site. Then, with nothing in `?open=`, it opens the first row. A remembered
  record that is no longer in the list gives way to the first row, while a
  link's own `?open=` is left alone even when it is on another page. Both
  moves replace the address, so Back still leaves the page. The record it
  opens by itself does not switch a narrow screen to the right panel or open
  a shut one. The open record has to be `?open=` and `showRightFor` its id, which is how
  Contacts already worked. A screen that loads its list itself, rather than
  in the route's loader, passes `ready: false` while the rows shown still
  belong to the address before the last change. The first row waits for it,
  so a remembered folder never opens a row from the folder it replaced.
  Note's library dashboard is the one that does.
- **The way back is taken before anything loads** (Tyler, 16 Nov 2026: "it
  loads the overview first and it takes 1 sec to redirect me"). Left to the
  hook alone, a bare address loaded and drew the Overview, and only then
  moved to the remembered section and loaded that too. On a live site this
  took about a second. So a dashboard route also sets
  `beforeLoad: restoreDashboardPlace(<its …Place key>, …)` and
  `ssr: ssrUnlessBare`, both from `dashboard-place.ts`. A menu click then goes
  straight to the remembered address, and only that section loads. The
  server does not draw a bare address, because it cannot read this browser's
  memory. The browser draws it instead and goes to the place first. Admin,
  the CRM and Automations do this. A dashboard whose route does not still
  gets back by the hook, just with the Overview showing first.
- **`crm-table.tsx`, `CrmTableRow`'s buttons.** A row ends in a bin when the app
  passes `onDelete`. It has a cog only when the app passes `cog`, for a row that opens a dashboard
  of its own. On any other row the cog did what a click on the row does, so it went on 1 Jan 2027.
- **A row press goes to the record's own dashboard; the cog opens the right
  panel** (Tyler, 14 Nov 2026: "clicking on the table item should always
  lead to another dashboard (if there is one) and the cog icon should always
  open up the right panel"). A row whose record has a dashboard of its own (a
  page's builder, a flow's canvas, a backtest's chart) opens it on a press,
  and its cog shows the record on the right. A row with no dashboard of its
  own opens on the right either way. Pages, Video's Flows, and Trade's
  Recipes and Backtests follow it. `buttons` adds icon buttons between the cog and the bin.
  Trade's Backtests rows use both: a chart that opens the run's chart and a
  recipe icon that opens its recipe (Tyler, 11 Nov 2026).
  A long name in `MainCell` is cut short rather than widening the table, so
  the buttons at the row's end stay in view. It is clamped to one line, not
  given no width, so the column still sizes to the whole name when there is
  room: with no width of its own the column fell to its 160px floor and the
  Users table read "Bet..." (Tyler, 11 Nov 2026).
  The name and its second line may wrap (`whitespace-normal`) even though
  the cell does not, because a line that cannot wrap gives the clamp nothing
  to cut: until 24 Nov 2026 a long name was clipped mid-word with no "…",
  as in Directory's "Two-for-one pasta Tuesd".
  A name that may break anywhere is one letter wide as far as the table is
  concerned, so a column sized to its names (`w-px`, beside an Email column
  that takes the rest) fell to 160px and Users read "Test..." (Tyler, 25 Nov
  2026: "users col got cut off"). Users' Name and the Inbox's From pass
  `oneLine`: once the table's container is `@2xl` wide, the name stays on one
  line up to 10rem and ends in "…" past that, so the column holds whole names
  and a very long one still cannot push the row's buttons off the edge. Below
  `@2xl` the name clamps as any other. To make the room, Users shows Role from
  `@5xl` and Plan from `@4xl`, and the Email floor is 6rem in Users and 10rem
  in the Inbox.
- **Cards and blocks in a side panel sit flush, one under the next** (Tyler,
  11 Nov 2026: "remove the spacing here for the right panels", then "the same
  for left panels too"). `PANEL_GUTTER` keeps its 15px at the panel's edges
  and has no gap between cards, the automation step panel likewise, and two
  "/" blocks in a row on a left page lose the 15px between them
  (`saving-document.tsx`); a block next to written text keeps it.
- **The first card or block sits straight under the panel's header**, left
  and right (Tyler, 11 Nov 2026: "remove this spacing here", "for both left
  and right panels"). `PANEL_GUTTER` has no top padding, nor does the
  automation step panel, and a left page that opens with a block drops the
  writing area's 15px top edge; a page that opens with written text keeps it.
- **Every card in a right panel has an icon** before its title (Tyler, 11 Nov
  2026, after Trade's details panel): `PanelCard`, the automation step
  `InspectorCard` and the shared `InspectorCard` (used by the email and page
  editors) all take `icon`.
- **A record's state sits on top, never in the footer.** `RecordFrame` takes
  `state`: Saved, a status, when something was sent. It draws on a line under
  the header that stays put while the record scrolls, and a second fact, such
  as a count, goes to its far end. The footer holds buttons alone, at the
  right, and a record with no buttons has no footer (Tyler, 29 Dec 2026: "move
  all the status indicator to the top"). `FooterState`, the old left side of
  the footer, stays only for apps' own panels that have not moved yet.
- **A record's name in the right panel header can rename it.** `RecordFrame`
  takes `onRename`: a click on the name turns it into a box, Enter or a click
  away saves, and Escape keeps the old name. A refused save keeps the box open
  on what was typed, after the caller's error toast. Without `onRename` the
  name is plain text, as before (Tyler, 3 Dec 2026, in Content: "i should be
  able to cliuck on the name on the right panel and rename the project or
  flow").
- **A ⋮ in a panel header sits 24px from the icons beside it.** Its dots are
  narrower than an icon, so `DashboardCardHeader` pulls any button marked
  `data-more-button` (the `TabbedMenu` trigger) 6px into the gap on each side
  (Tyler, 11 Nov 2026: "the icon spacing of the right panel has to match with
  the spacing from the middle panel").
- **`panel-card.tsx`, `PanelCard` and `PanelHeading`.** The grey folding card
  of a side panel, which remembers being open or shut, with a muted note after
  its title, a badge, a button of its own and a footer of buttons. Its cog and its own buttons show only while the card is
  pointed at or focused (Tyler, 20 Oct 2026: "all these should be hover to
  show only"); always on a phone. Hidden, they take no room, so a title has
  the card's whole width in a narrow side panel and is cut short only while
  the card is pointed at (Tyler, 5 Nov 2026, of Promo's network cards
  reading "Reddi..."); before that they were see-through and still held
  their place.
  It has no fold arrow: pressing the heading folds and opens the card
  (Tyler, 11 Nov 2026: "remove the arrow toggle").
  Inside an `InspectorCollapseAllProvider` it also folds or opens with the
  panel header's `InspectorCollapseAllButton`, as `InspectorCard` does
  (`useCollapseAllCommand`, 10 Nov 2026, first for Trade's open backtest and
  bot, whose header button reads "Shut every card" through its `noun`).
  `icon` draws a 16px mark before the title, such as a network's on Promo's
  network cards. `openWhen` opens a folded card each time it turns true,
  whatever was remembered, so a row picked from elsewhere (a notice's link)
  is never hidden inside a shut card; folding it again is still allowed.
  Both came from Promo's project column, 5 Nov 2026.
  `PanelHeading` is the one small-caps heading over a group inside a panel.
  `PanelBox` is the same grey box with no heading and no fold, for a record's
  opening card whose first line is the record's own name, as the open
  contact's is.
- **`DashboardCardTitleHeader` may leave out its icon**, so the title starts
  the row, as the Contacts list's middle header does in Tyler's mock of
  20 Oct 2026.
- **`search-toggle.tsx`, `SearchToggle`.** The magnifying glass in the middle
  header that opens into the search box. Escape empties and closes it.
- **`filter-popover.tsx`, `FilterPopover`.** The ghost Filter button that
  counts the filters set, and its dropdown. The screen fills it with its rows
  or its own builder; the frame adds Clear and the screen's save button. A
  Group row is not in it yet, because no shell screen groups.
- **`new-record-dropdown.tsx`, `NewRecordDropdown`.** The frame of the
  "New …" dropdown: the screen's fields, then "Create …" at the bottom right,
  and Enter makes it. The screen holds the typed values, so clicking away
  keeps them for the next opening.
- **`mass-select.tsx`.** `MassSelectButton`, the "Select" / "Hide select"
  button in the header, left of the search (Tyler, 5 Nov 2026), which Contacts
  uses. `MassSelectChip` is the older chip beside the first column's heading,
  shown while that heading is pointed at (put `group/title` on the heading);
  lists an app drew for itself still use it until they move. `SelectedMenu`, the "N selected"
  button with its moving rainbow edge and a menu that steps into pages with a
  back arrow; Escape on a page goes back. `SelectedMenuRow` and
  `SelectedMenuSeparator` are its lines.

- **`dashboard-tabs.tsx`, `DashboardTabs` and `DashboardTabButton`.** The tabs
  in a panel header, with a count after the word. They are drawn the way
  Admin → Styling → **Dashboard tabs** says for the whole site: the grey
  pills, or words with a line under the one showing. Tyler, 20 Oct 2026: "Line
  tab or pill tabs should be a choice all apps can make", with pills for a
  site that never chose. Either way the marker slides to the tab picked, on
  the pill's own curve (`useSlidingPill` with `variant: "underline"` draws the
  line), and a row too long for the header scrolls sideways.
  `DashboardTabButton` is a control drawn as one more tab, such as Project's
  More dropdown. The setting is `ShellStyling.dashboardTabs`
  (`src/lib/layout/styling-values.ts`), optional, so a site saved before it
  existed reads as pills. The CRM inbox's All / Unread uses it too. Tyler,
  4 Nov 2026: "wire the dashboard widgets tabs to the settings tab styling". In
  a card header the tabs' box is as tall as the header row, so the line sits on
  the header's bottom divider ("border to be at the edge").
- **`saved-views.tsx`, `SavedViewsControls` and `SaveViewDialog`.** Views: a
  person's own named filters on one dashboard, the Views button with its menu
  ("Delete views…", a cog per row for Edit view) and the Save view window,
  moved here from Project on 20 Oct 2026. They live in the `saved_views` table
  (`src/server/saved-views.ts`, migration `0097_custom_shell_saved_views.sql`),
  each under a screen key `<kind>:<record id>`, such as `project:<id>`. The
  app that owns a kind answers for it in `savedViews.screens`
  (`src/server/app-options.ts`): who may keep views on the record, which
  filters a view keeps, and the names those filters point at when saved. A
  kind no app named is refused. At most 30 views per person per screen, names
  up to 60 characters. The screen opens a view itself (`onOpen`), so it can
  say what the view names that has gone and open with the rest. The table
  cannot cascade from an app's record, so the app calls `deleteSavedViewsFor`
  where it deletes one or takes a person off it.
- **The picked view stays picked.** Tyler, 2 Nov 2026: "It should stay the
  same view I selected even on refresh", "whatever view I selected, that view
  should show inplace of "Views"", with a rainbow border around the button.
  `SavedViewsControls` remembers the view last opened, in this browser, per
  screen (`saved-view:<screen>` in localStorage). The button then shows its
  name inside the same moving rainbow edge as the "N selected" button, and
  its row in the menu has a tick. Arriving with no filters in the address,
  from the left menu or a new tab, opens that view again; an address that
  already has filters, such as a shared link, wins. Narrowing on top of it,
  such as Project's pinned project card, keeps the view, and undoing that
  goes back to it, the view's own project included: the screen reads the
  pick with `readActiveView` (`src/lib/saved-views.ts`) when it is undone
  (Tyler, 2 Nov 2026: "clicking on project again does not go back to my
  saved view"). "No view" at the top of the menu forgets the pick and
  calls the screen's `onClose`, which takes the view's filters away. A view
  deleted since is simply not picked.

What goes inside the panels, piece by piece, is in `three-panel-pieces.md`.

## Which screens use them

- **Contacts, `/admin/contacts`.** Every piece above.
  `src/components/broadcasts/contacts-dashboard.tsx` is the place to start
  reading.
- **The CRM, `/admin/crm`.** `ThreePanels`, `SidePanelCollapseButton`,
  `DashboardTabs`, `FilterPopover`, `SelectedMenu` and the page pieces in
  `page-blocks.md`, since 7 Nov 2026.
  `src/components/crm/crm-workspace.tsx` is the place to start reading.
- **Video's Viral project, `/admin/video-viral/<id>`.** `ThreePanels`,
  `PanelCard`, `DashboardTabs`, `SearchToggle`, `FilterPopover`, mass select,
  `NewRecordDropdown` (the Creators card's +) and saved views, since 20 Oct
  2026. `apps/video/src/components/video-viral/viral-project-screen.tsx`.
- **Project** uses `DashboardTabs` and the shell's saved views since 20 Oct
  2026, and still draws its own copies of the rest
  (`apps/project/src/components/project/`). Trade draws its own layouts.
  Moving them onto these pieces is the open picks in the shell's task
  "Three-column dashboards".

## Things to know when using them

- **A side panel's card list needs one column that may shrink.** A grid sizes
  its column to its widest row, so a long name pushes the whole panel sideways.
  Give the list `grid grid-cols-[minmax(0,1fr)]` and each row `min-w-0`, as
  the Contacts dashboard's Segments card does.
- **A table in a panel hides columns by the panel's width.** Put
  `@container/list` on the panel and `hidden @2xl/list:table-cell` (and wider
  steps) on the columns, because the panel is about half the window. The main
  column's 320px page minimum is too wide for a panel, so set `min-w-40` or
  similar on it.
- **The header's buttons narrow by the header's width.** Give the header
  `@container`; Filter and "New …" drop their words below `@max-3xl`.
- **On a phone the list header takes a second line** (`CrmListHeader`, under
  640px, 23 Dec 2026). The tabs and the buttons come first and the buttons stay
  together. "N selected" and the search box go below them when one line is too
  short, and a wide row of tabs has the first line to itself. On one line the
  search box lay over Select on Media library, Subscribers and Travel's
  Places, so it could not be clicked, and Users showed no tabs.
- **A toast shown from an effect on first load must wait a tick.** On a fresh
  page load the toaster starts listening in the same commit, after the page's
  own effects, and drops a message sent before it. `setTimeout` it, as the
  Contacts dashboard does for a link to a deleted segment.
