---
name: Ui-standards
description: UI standards for building or modifying any interface in this monorepo. Custom Shell is the reference for shared primitives, spacing, controls, tables, modals, loading states, and accessibility.
tags: ui, design-system, standards
---

# UI standards

Custom Shell (`apps/shell`) is the reference implementation. Reuse its
working patterns instead of inventing parallel buttons, forms, tables, cards,
modals, loaders, or scroll areas.

## What is exact and what uses judgement

- A primitive that exists in more than one app under `src/components/ui/` must
  match Custom Shell's version. Change the Custom Shell primitive first, then
  carry that finished change to other apps.
- Feature components outside `src/components/ui/` use judgement. Preserve the
  app's purpose while following the spacing, form, table, modal, loading, and
  accessibility patterns below.
- File components by feature. Custom Shell uses `account/`, `admin/`,
  `automations/`, `feedback/`, `media/`, `settings/`, `shell/`, and `shared/`.
  Only move a component into `shared/` after a second feature uses it.

## Shared building blocks

- Use the primitives in `src/components/ui/` and the established wrappers in
  `src/components/shared/`.
- Use `src/components/ui/field-label.tsx` when a field needs help text. Help
  sits behind an "i" beside the label, never in a paragraph under the control.
  A click opens it and pointing at it does nothing (Tyler, 30 Dec 2026: "make
  the tooltip on click, not hover"). Help with no field, such as a heading's,
  is `InfoTip` from the same file.
- Use `src/lib/hooks/use-table-sort.ts` for sortable tables and
  `src/lib/hooks/use-selection.ts` for row selection.
- Every image field uses `src/components/shared/image-upload.tsx`. Choose its
  shape through `aspect` and its crop through `fit`; do not hand-roll upload
  buttons or file inputs.
- Use semantic theme tokens. Do not hardcode light or dark colors in a feature
  component.

## Page surfaces and spacing

- The default page canvas is `bg-muted/60`. Cards and tables sit above it using
  the shared `Card` and `TableSurface` primitives.
- `src/components/shell/dashboard-content.tsx` owns page padding and the gap
  between page-level blocks. Do not add a second page-padding wrapper.
- Custom Shell's content gutter comes from `--shell-gutter`. Card stacks use
  that same value through `CardGroup` in `src/components/ui/card.tsx`.
- Public fixed layouts use 8px on narrow screens and 12px on desktop:
  `gap-2 md:gap-3` or `space-y-2 md:space-y-3`.
- Small gaps inside a card may use `gap-1` or `gap-2`. Do not use page-level
  ad-hoc margins or unrelated gaps.
- Design narrow and desktop layouts together. Avoid arbitrary widths, radii,
  shadows, gradients, pills, and badges.

## The public frontend has one left and right edge

Signed-out pages drift because each new block picks its own horizontal padding.
One container sets the left and right edge for the whole page and everything
inside it is flat. This covers every public screen in every app, including the
components under a `public/` folder.

- **`src/components/shell/public-page-frame.tsx` owns the edge.** Its `<main>`
  sets the left and right padding, and the column inside it sets the page
  width. No other file on a public page sets either one.
- **Everything the frame renders starts at zero.** A page, hero, section, row
  or block inside it gets no `px-*`, no `mx-auto`, no `max-w-*`, no
  `container`, and no responsive ramp such as `sm:px-6 lg:px-8`. Vertical
  spacing and gaps are still the block's own. The left and right edge is not.
- **The edge is 16px and never moves.** `px-4` on `<main>`, on the header and
  on the footer, at every width and whatever the settings say. Those three are
  the only places that may set it.
- **The Spacing setting does not touch the edge.** It is for the gaps between
  blocks and inside the grids of cards, and nothing else. It used to write the
  edge as well, so moving the slider walked the whole page in from the window
  and a spacing of 0 put the content against the glass. Tyler's call on
  30 Sep 2026: that spacing belongs to the page wrapper, so the slider ignores
  it. Flat mode is no exception, and it keeps the 16px while losing its gaps.
- **The header and footer carry their own `px-4`**, because they render
  outside `<main>` and it is the same number. Their capped box carries no
  padding at all. A header that sets `px-6` inside a `max-w-6xl` box puts the
  logo 24px further in than the card below it, which is the stagger visitors
  notice first.
- **Read the runtime gutter through `pageGutter`.** The gaps between blocks
  are a Settings → Styling number. Import `pageGutter` from
  `src/lib/layout/shell-gutter.ts` instead of writing `var(--shell-gutter)`
  again, or the fallbacks drift apart file by file. It is the gaps, never the
  edge.
- **A phone's gap is the 16px edge, or the setting when that is smaller.**
  Below 640px, where the card grids stop being one per line, the gutter is
  capped so the gaps match the edge and a phone is never more spaced out than
  the desktop. Tyler asked for the two to match on 30 Sep 2026. Flat mode needs
  no exception, because 0 is already under the ceiling.
- **Never write `--shell-gutter` as an inline number.** An inline value beats a
  media query, so a number set on the element could never change with the
  window. `public-page-frame.tsx` sets `--shell-gutter-phone` and
  `--shell-gutter-wide`, and `theme.css` picks one and writes
  `--shell-gutter`.
- **A full-width block pulls out, it never pushes the others in.** A row that
  must touch the window edge uses `-mx-4`, the value the frame set, and
  restores the inset on its own content, the same move as the divider rule.
  Never a fresh number such as `-mx-6`, and never the gutter.
- **Padding inside a card belongs to the card.** `Card`, `TableSurface` and
  `DashboardCardHeader` bring their own. Adding padding to a page wrapper so a
  card looks right means the wrong component is holding the content.
- **The check before calling it done.** Open the page wide and read down the
  left edge. The header logo, the first heading and the first footer link sit
  on one vertical line. If one is further in, a wrapper inside the frame added
  padding of its own.

## Custom Shell runtime styling

Custom Shell lets each workspace adjust its gutter, content background, card
borders, chrome, and modal appearance. The saved values live on `ShellConfig`
in `src/lib/custom-shell.tsx` and are applied by
`src/components/shell/shell-layout.tsx` and `src/theme.css`.

- New page containers consume `--shell-gutter` instead of hardcoding spacing.
- Content surfaces use `Card` or `TableSurface` so runtime border settings reach
  them.
- Workspace card headers use `DashboardCardHeader` from
  `src/components/shared/dashboard-card-header.tsx`. The component owns the
  57px height, 12px padding and bottom divider. Title, tab and custom
  header rows compose it instead of repeating those values.
- **An editor's right-hand options panel uses `InspectorCard`** from
  `src/components/shared/inspector-card.tsx`, not the white
  `CollapsibleSettingsCard`. It is a grey box with a border, a 15px heading and
  an arrow that is always drawn. The difference is what the card sits on: a
  settings page is a column of white cards on a grey canvas, while an options
  panel is a white panel beside a canvas, and a white card on a white panel
  reads as one long list rather than a set of groups. The newsletter editor and
  the page editor both use it; a third panel joins them rather than inventing a
  card of its own. A three-column dashboard's side panels use `PanelCard`
  instead (see Three-column dashboards).
- **Every border follows the border settings in Settings → Styling. No
  component draws its own.** Divider and frame lines are a plain `border`,
  `border-b`, or `border-t` with no color class. They then take `--border`,
  which is what the Divider lines setting writes. Naming a shade —
  `border-foreground/10`, `border-foreground/5`, `border-black/10` — looks
  right at the default and then never moves when the setting changes.
  `src/components/shared/dashboard-card-header.tsx` is the reference.
- **Every scrolling box uses `ScrollArea`** from `src/components/ui/scroll-area`,
  never a native `overflow-auto` / `overflow-y-auto` box — the native scrollbar
  is the fat grey browser one and looks foreign next to the thin themed thumb.
  For a table with a sticky heading, the ScrollArea viewport must be the one
  box that scrolls both ways: switch off `Table`'s own sideways container
  (`containerClassName="overflow-visible"`) and add
  `<ScrollBar orientation="horizontal" />` — `TradeTablePanel` in
  `apps/trade/src/components/trade/trade-table.tsx` is the reference.
- **Dividers run edge to edge.** A divider inside a padded container stops
  short of the surface's edges and reads as a broken line. Pull it out to the
  edges with negative margins matching the container's padding (`-mx-3` inside
  `p-3`) and restore the content inset on the section itself (`px-3`). — popovers, dropdown menus,
  selects, sheets, toasts — get the settings from CSS variables that
  ShellLayout writes on the document root (`useBorderStyleVars`), and theme.css
  draws a dropdown's edge, the cards in it and its buttons in one line, Styling →
  Modal and popover → Border (Tyler, 30 Dec 2026: "why is the border here different than
  from the button"). Do not restate a ring or border on their
  content, and do not copy computed styles across the portal by hand.
- **One edge, one line, one strength.** Where two things meet, exactly one
  of them draws the line, at the plain `--border` strength, drawn once. Tyler
  has reported a "double border" again and again (14, 19 and 21 Oct 2026: "the
  border is a recurring problem I thought we fixed"), and every time it was one
  of these:
  - **Two lines on one edge:** a section's `border-b` and the next header's own
    top line, or a panel's frame and a hairline one pixel inside it.
  - **One line drawn twice or darker:** a box-shadow listed twice, a border
    plus a ring, or a see-through line painted over a grey band so it comes
    out darker than its neighbours. A darker line under a grey band reads as
    two lines even when it is one pixel.
  - **A line that frames an empty strip:** a grey band with a line on each
    side and nothing in it.
- **Before fixing a double border, measure it.** Take a Playwright
  screenshot at `deviceScaleFactor: 2`, read the pixel shades down one column
  through the edge, and compare them with a divider known to be right (a
  panel header's line). Two dark rows, or one row darker than the rest, is
  the fault. Then take away the extra line. Never hide the one that belongs
  there: hiding the line above a table header to "fix" the one below it only
  moved the complaint (21 Oct 2026).
- **The table header's bottom line is drawn once, in `theme.css`.** Never add
  a second box-shadow, a `border-b` or a ring to a `th` or a header row, and
  never stack the line to make it "stronger". When it looks too faint, the
  Divider lines setting is the control.
- Selected-state outlines and deliberate drawings, such as a measuring overlay
  or an annotation on a chart, keep their own color. Everything meant to read as
  a dividing line does not.
- A canvas or chart library that cannot read CSS still uses the same token:
  resolve it off the page and hand the result to the library, the way
  `apps/trade/src/lib/trade/chart-theme.ts` does for its axis lines. A fixed
  alpha of the foreground is the same mistake in a different place.
- The sidebar and sticky header both use `bg-sidebar`; do not color them
  separately.
- Modal rules use the shared dialog slots. Do not restate modal padding,
  borders, backgrounds, or overlay opacity in a feature component.

## Three-column dashboards

Tyler, 19 Oct 2026: every three-column dashboard follows one pattern, as alike
as possible, and the project page in Project is the reference
(`apps/project/src/components/project/project-workspace.tsx`). Where a screen
needs something this pattern doesn't cover, or the pattern needs a piece that
doesn't exist yet, he picks between building it and leaving it off; the open
picks are in the shell's task "Three-column dashboards" (workspace-4,
`apps/shell/workspace/tasks/three-column-dashboards.md`).

**Which screens.** Project's project page, My dashboard, Team dashboard and
Task types; Contacts with its segments (`/admin/contacts`, every app, once
rebuilt as one three-column page, before CRM) and CRM (`/admin/crm`, every app); Trade's social feed, creator
dashboard, backtest run and live flow run; Video's viral project and
favourites. Editors are not dashboards and are left out: the automation,
broadcast and system email editors, Video's studio and carousel studio,
Trade's recipe editor, the front page editor, and Trade's exchange desk.

- **Layout.** Left 16% (16 to 36), middle 68% (at least 32), right 16% (16 to
  36). **Every side panel opens at the narrowest it can be dragged to**, its
  `defaultSize` equal to its `minSize`, and the middle takes the rest. This
  holds on every screen with resizable side panels, editors included (Tyler,
  31 Oct 2026: "The default width needs to be the narrowest width the panel
  have", after the fifth time of asking, then "The problem persist on many 3
  panels dashboard like the broadcast dashboard. Scan all dashboards on all
  apps and fix them all"). A remembered layout outranks the default, so moving
  a default means bumping the number on the screen's layout key, or browsers
  that kept the old widths never show it. A side panel collapses to nothing and comes back from a
  `PanelReopenTab` on the middle panel's edge; a double-click on blank space
  toggles it. Widths are remembered per browser through
  `useRememberedPanelLayout`, with the key listed in `panelLayoutKey`
  (`src/lib/layout/panel-layout.ts`). Each panel is a `WorkspacePanel`. The
  reference is `ThreePanels` in
  `apps/project/src/components/project/three-panels.tsx`.
- **Under 1280px the side panels give way.** From 1000 to 1280px, a tablet on its
  side, the list and a 320px right panel stand side by side, and the left one is behind
  a pill (31 Dec 2026). Under 1000px one panel shows at a time, behind a pill row of
  the three names. All three stay mounted, and the hidden ones are `display: none`, so
  the keyboard can't reach them. Opening a record switches to the right panel. This row is navigation, not
  content tabs, so it stays pills whatever the tab rule below says. Trade's
  dashboard at `/trade` is the one exception: under 1280px it is the chart with
  a bar of four buttons along the bottom (Left panel, Positions, Browse, Right
  panel) sliding each panel up over it (Tyler, 13 Nov 2026), in
  `apps/trade/workspace/docs/screens/dashboard-on-a-phone.md`.
- **A side panel's body: first card straight under the header, and wired to
  Panel cards → Opacity.** Tyler, 13 Nov 2026, after both came back on Trade
  and Bots: "The blank strip and the right panel first block not wiring to the
  opacity setting is a persistent problem." Settings → Styling → Panel cards →
  Opacity reaches a side panel's first card through `theme.css` alone, so a
  panel that misses one of these marks silently ignores the setting. Every left
  page panel, right record panel and inspector, in the shell and in every app's
  own copy of one:
  - **The box that directly holds the cards carries `data-side-panel-body=""`**,
    the div under the panel's `ScrollArea` with `PANEL_GUTTER` and `pt-0`
    (`admin-page-panel.tsx`, `crm/record-frame.tsx`). A right panel built on
    `RecordFrame` has it already; a panel frame of an app's own does not until
    it is added.
  - **Cards are the shell's `PanelCard`** (`data-slot="panel-card"`,
    `data-panel-card-tile`), and page blocks a `BlockCard` with
    `data-block-card` and `data-block-tile`. An app's own copy of either must
    carry the same attributes.
  - **The white body inside a card is painted from the shell's variable,
    never a plain colour.** A block's tile is
    `[--block-body:color-mix(in_oklab,var(--muted)_var(--shell-block-body-shade,0%),var(--card))] bg-[var(--block-body)]`,
    with its table heading and totals rows on `var(--block-body)` too, exactly
    as `shared/notes/block-card.tsx`; a panel card's tile is the shell's
    `data-panel-card-tile`. The setting turns the first card see-through by
    changing that variable, so a tile left on `bg-card` stays solid white under
    a see-through heading (Tyler, 13 Nov 2026: "you forgot the opacity for the
    body too", then "this change needs to be applied to all the apps and
    update skill too"). Trade's own block card was the one copy that did this.
  - **The cards are siblings, never each in a wrapper.** The rule is
    `[data-slot="panel-card"]:first-of-type`, so a card wrapped in its own div
    is "first" too and turns see-through with the real first card. A popover
    that needs the card's position finds it from a hidden marker just before
    it (`trades-popover.tsx` in Trade), never by wrapping it.
  - **No space above the first card.** The body has no top padding, and a
    page editor drops its own 15px top edge when a block opens the page:
    `[&_.page-rte_.tiptap:has(>.react-renderer:first-child)]:!pt-0` beside
    `!pt-3.75` in `saving-document.tsx`. An app's own copy of that file needs
    the same line, or a blank strip shows under the header.
  - **Check it by measuring, not by reading.** With Opacity below 100%, the
    first card's background and its body's (`[data-block-tile]` or
    `[data-panel-card-tile]`) both have an alpha below 1 and the second card's
    do not, and the header's bottom equals the first card's top
    (`getBoundingClientRect()`). At 100% the first card's background has an
    alpha of exactly 1, a top block included: the setting is its whole
    solidity, never a share of the 60% other blocks are drawn at (Tyler,
    14 Nov 2026: "if we already have the opacity setting then it makes no
    sense to have a fixed opacity for one block"). Do this on every side
    panel the change touches, in the running app, before calling it done.
- **Every panel starts with `DashboardCardHeader`** (57px). The left panel's is
  `DashboardCardTitleHeader`: a back arrow or an icon, the title, then the pin
  and the cog. Tabs sit inside a header, never in a second row under it.
  - **A tab's own choices are a dropdown in the header, never a second
    row.** Tyler, 7 Nov 2026, on the CRM: "We dont need a second subnav. Just
    put it as a dropdown filter here", between Filter and the New button. It
    names the choice showing and its count, and lists every choice with its
    count. It is the shell's `ViewMenu` (`src/components/shared/view-menu.tsx`).
- **A left panel about one record has a banner and an avatar**, drawn as the
  project page does (`project-details-panel.tsx`). A record is one project,
  team, person, creator and the like.
  - The banner lies behind the header and the top of the panel at 30 out of
    100 strength, fading into the panel, so the header still reads over it.
  - The avatar is a circle with a 2px edge at the banner's foot. Beside it are
    the record's name, one muted line (its client, team or handle) and its
    status if it has one.
  - Both are set in the record's settings window, in a Pictures card holding
    the shell's `ImageUpload` fields, by whoever may change the record's
    settings, from pictures they uploaded to the media library.
  - With neither picture there is no banner and no avatar row; nothing stands
    in for them. An avatar from elsewhere (a creator's X picture) shows with no
    upload.
  - A left panel that is a list or figures (an inbox, a list of types, a run's
    stats) has neither.
- **Tabs are a site's choice, pills or underlined.** Tyler, 20 Oct 2026:
  "Line tab or pill tabs should be a choice all apps can make." Settings →
  Styling → Dashboard tabs picks one for every dashboard on the site, and a
  site that never chose gets pills. This replaced the rule of 19 Oct 2026
  that the count decided (3 or more underlined, 1 or 2 pills).
  - Every tab row in a dashboard's panel header is the shell's
    `DashboardTabs` (`src/components/shared/dashboard-tabs.tsx`), so it
    follows the setting. A "More" dropdown drawn as a tab is
    `DashboardTabButton`.
  - Either way the marker slides to the tab picked: the pill, or the line
    under it (Tyler, 20 Oct 2026: "line tab should use the sliding animation
    too like pill").
  - Words only, no icons. A count goes after the word, as the tab's `count`.
- **The middle header's toolbar**, right of the tabs, in this order: the "N
  selected" button while rows are ticked, the search toggle, Filter, Views,
  the people filter, then the one primary "New …" button. In a narrow panel
  (`@max-3xl`) the button keeps its icon and drops its word, and Filter and
  Views keep their icons.
- **The primary "New …" button opens a dropdown, not a window** (Tyler, 19 Oct
  2026: "Every dashboard probably need to add something that belongs to it").
  It names the thing the screen holds: New task, New meeting, New field.
  - The dropdown holds the title first, then the thing's own fields in pairs:
    who, when, its status and priority where it has them, then its tags and
    the like. "Create …" sits at the bottom right; Enter in the title makes it.
  - It has no "More options". The full window opens on its own only for what a
    dropdown can't hold: pasting several lines at once, or a kind that asks
    for fields when it is made.
  - A "+" on a column, a group heading or a person's row opens the same
    dropdown already set to that column, group or person.
  - Clicking away keeps the typed title for the next opening; the rest starts
    again from where it was opened.
  - Adding something small inside a side panel's card (a milestone, a step) is
    that card's own + with a `CardDropdown`, not this button.
  - A screen whose records only arrive from outside (incoming messages,
    imported posts, a finished run) has no New button.
  - The reference is `QuickNewTask`
    (`apps/project/src/components/project/quick-new-task.tsx`) until its frame
    moves to the shell.
- **A middle panel that lists records has search, Filter and Views** (Tyler,
  19 Oct 2026: "I think most dashboard needs those"). Records are tasks,
  conversations, posts, videos and the like. A middle panel that is a chart, a
  calendar or a canvas has none, and a list short enough to read whole may
  leave them off.
  - **Filter** is a ghost button that counts the filters set ("Filter 2") and
    opens a popover: a row per filter (a label, then its Select), then the
    Group row where the panel groups, then Clear and "Save as view". Clear
    empties the filters and leaves Group alone. The filters live in the
    address, so a pasted link opens the same view. The people filter stays a
    dropdown of its own in the toolbar.
  - **Views** are filter sets saved per person with a name. The Views button
    lists them and applies one, "Save as view" in Filter makes one, and a view
    whose person or tag has since gone says so instead of failing.
  - Views are the shell's `SavedViewsControls` and `SaveViewDialog`
    (`src/components/shared/saved-views.tsx`), kept in the shell's
    `saved_views` table. The app registers each screen's kind in
    `savedViews.screens` (`src/server/app-options.ts`). They moved there from
    Project on 20 Oct 2026, when Tyler asked for them on Video's Viral project
    and said "Fix project too".
  - The Filter frame is the shell's `FilterPopover`
    (`src/components/shared/filter-popover.tsx`); Project's
    `TaskFilterPopover` is the drawing it was taken from.
- **A row press goes to the record's own dashboard; the cog opens the right
  panel.** Tyler, 14 Nov 2026: "clicking on the table item should always lead
  to another dashboard (if there is one) and the cog icon should always open
  up the right panel". A row whose record has a dashboard of its own (a page's
  builder, a flow's canvas, a recipe's canvas, a backtest's chart, a project's
  page) opens it on a press, and the row's cog (`CrmTableRow`'s `cog`) shows
  the record on the right. A row with no dashboard of its own opens on the
  right either way. Never the other way round. Admin's Pages, Video's Flows,
  and Trade's Recipes and Backtests are the references.
  - **Content is the exception, by Tyler's choice.** Since 28 Nov 2026 one
    click on such a row in Content shows it on the right and a double click
    goes in, with no cog ("clicking on content once opens up the right panel
    and double click goes to the editor", then "Content's lists only" and, of
    the cog, "Remove it"). Never turn Content's lists back; never carry this
    to another app unless he asks. `apps/content/workspace/docs/one-click-two-clicks.md`.
- **A record clicked in the middle opens a shut right panel.** Tyler, 27 Dec
  2026: "if the right panel is collapsed and I click on the middle table item
  then the right panel should open up and not stay hidden. This is a problem
  for shell and all apps. Change all apps to this new rule". It holds for
  another record and for the one already open. The panel stays shut on a
  reload, for a first row that opens by itself, for a row's other buttons and
  while a click ticks rows. `ThreePanels` does this; a list of an app's own
  marks its open row with `aria-current="true"`
  (`docs/shell/three-column-dashboards.md`).
- **A middle list whose rows can change together has mass select** (Tyler,
  19 Oct 2026: "the mass select function as well"). It replaces the Tables
  rule's always-shown tick box column on these screens.
  - The tick boxes, and drag handles where rows reorder, stay hidden until
    "Mass select" is pressed. It sits in the header, left of the search
    (Tyler, 5 Nov 2026: "Move the mass select button to here"), drawn with
    `MassSelectButton`, and on a narrow header shows its icon alone, as Filter
    does. Pressed, it reads "Hide select", which hides them again and clears
    the ticks. A list still showing the older chip beside its first heading
    moves when it is next worked on.
  - Ticked rows gather in one "N selected" button in the header, left of the
    search, with a 1px moving rainbow edge that holds still for anyone whose
    device asks for less motion.
  - Its menu holds the most common change first (Mark Done), then each other
    change as a row that steps into its own list with a back arrow, then
    "Clear selection". Escape on a list goes back; on the first page it closes.
  - Each change is one request; the result names how many changed and each
    one refused with its reason.
  - A list nobody changes in bulk (a read-only feed, a run's results) has
    none.
  - The reference is `TaskList` (`task-list.tsx`) and `TaskBulkMenu`
    (`task-bulk-bar.tsx`) in `apps/project/src/components/project/`, until
    they move to the shell.
- **Side panel bodies** are a `ScrollArea` holding `grid gap-3 p-3`. Groups in
  them are the shell's `PanelCard` (`src/components/shared/panel-card.tsx`;
  Project still has its own copy): a grey box that folds and remembers it,
  with a note after the title, a badge, a cog or + of its own, and a footer of
  buttons. Small-caps headings use one shared heading, never a copied class.
  - **One screen is trying flat sections instead.** Video's Viral project
    draws its left panel as sections with no box or grey, split by a line
    running to the panel's edges (Tyler's design, 20 Oct 2026;
    `apps/video/src/components/video-viral/flat-section.tsx`). Every other
    dashboard keeps `PanelCard` until Tyler decides.
- **A card's header buttons show on hover only.** Tyler, 20 Oct 2026,
  pointing at a card's cog, + and arrow: "all these should be hover to show
  only." The cog, the card's own buttons and the fold arrow stay hidden until
  the card is pointed at or holds the keyboard's focus, folded or open. A
  button whose dropdown or footer is open stays in view, and a screen with no
  pointer (a phone) always shows them. `PanelCard` does this for every card;
  there is no switch to turn it off. The title, its note and its badge always
  show.
- **The right panel has no × and is never emptied by hand.** Tyler, 23 Oct
  2026: "There is no 'x' icon to close the right panel to show an empty panel.
  The first load always show the first task and then it remembers what task
  I'm on afterwards." With a record open, its header holds the status or title
  on the left, the record's action icons, then a cog. A panel in the look of 30
  Dec 2026 has its actions in the footer instead (see "Side panels and
  dropdowns: the look of 30 Dec 2026"). Only a list with no
  records at all leaves it empty: a `DashboardCardTitleHeader` naming what will
  show there, then a centred icon and one line, such as "Click a task to see
  its steps and chat here."
- **Every three-column dashboard opens a record on arrival and goes back to
  where it was.** Tyler, 19 Oct 2026: "Make the first load on contact to load
  the first contact on the load so that the right sidebar has something to
  load. And then the dashboard remembers where it was before and make this
  mandatory for all 3 col dashboards".
  - Opened at its bare address, from the left menu or a bookmark, the
    dashboard returns to the address it last had: its search, filters, picked
    group, sort, page and open record. An address that already says
    something, such as a shared link, wins.
  - With no record open after that, the first row of the list opens, so the
    right panel is never empty on arrival. A remembered record that has gone
    gives way to the first row.
  - After arrival the open record changes only when another is picked; there
    is nothing that closes it.
  - On a narrow screen the list stays in front; the record opened by itself
    waits behind its pill.
  - The place is kept per browser, per person and per site, and the open
    record is `?open=<id>`. `ThreePanels` will not draw without its `place`
    (`src/lib/layout/dashboard-place.ts`), so a dashboard built on it cannot
    leave this out.
- **Settings.** The cog in a panel's header opens the settings window for the
  panel's subject (a project, a team, a type). In the look of 30 Dec 2026 there
  is no window: the subject's fields are lines in its panel. A card's own small options open
  a `CardDropdown` from the card's cog or +.
- **Loading, empty and error states** stay inside the panel: `LoadingRow`
  (`src/components/ui/loading-row.tsx`) while loading, a muted line saying what
  is missing and what to do when empty, never a page-level spinner.

## Side panels and dropdowns: the look of 30 Dec 2026

Tyler, 30 Dec 2026: "I want to revamp the ui for the left, right panel and
dropdown. I want all modals to be dropdowns."

**Where it applies.** Every dashboard of Admin, the CRM and Automations. Admin →
Users went first and is the reference:
`http://localhost:3002/admin/dashboard?tab=users`. The CRM's Inbox is the
reference for a footer with a reply box. This section wins over every older rule
in this file on those screens. The Settings pages, the account pages, the front
page editor, the media picker, the workspace switcher and the member's own
feedback window are still windows: ask before changing one. Other apps get the
pieces with their next shell merge. How each part behaves is in
`apps/shell/workspace/docs/ui/dropdowns-that-replaced-windows.md`, and which piece
draws which part of a dashboard is in `docs/shell/three-panel-pieces.md`. Build a
dashboard from those pieces, never by hand.

### Right panel: the record's fields

- **Every record's first section is "Details"** (Tyler, 30 Dec 2026: "every panels must
  have a "Details" toggle"). Use `RecordDetails`
  (`src/components/shared/record-details.tsx`). Every field shows once.
- **Three or more related fields get a card of their own** after Details, named for
  what they are: Visit, Contact, Page (Tyler, 31 Dec 2026, of a listing with nineteen
  lines in Details: "it must be in a toggle like this"). Use `RecordGroup`. One or two
  stay in Details. When a line in it can stop the save, give the card `openWhen`, so
  the words in Changes open it.
- **Photos are the last line of Details** (Tyler, 31 Dec 2026: "Photos should always be
  in the bottom of the block so it doesnt break the rows").
- **Long words sit beside their name** like every other value, and wrap
  (`PropertyLong`). Only photos go under it (`stacked`).
- **No strip of words over the record.** A dot after its name has the colour of its
  status, and turns orange when something needs a look. A click on it says the status
  and why (Tyler, 31 Dec 2026: "Remove all alerts here and instead add a color dot
  status"). Give `RecordFrame` a `status`, and put what needs a look in a
  `RecordNotice` (`src/components/shared/record-status.tsx`).
- **Every section is a `PanelCard`** (`src/components/shared/panel-card.tsx`) with an
  icon and a name, such as Details, Plan or a subscriber's Activity. Never build a
  plain fold heading instead: one was tried on 30 Dec 2026 and Tyler had the cards
  put back ("lets go back to the old right panel header ui"). `tip` puts an "i" at
  the heading's right, and `startShut` starts it folded.
- **A folded card is white and an open one is grey** (Tyler, 30 Dec 2026: "when
  collapsed, the bg is white. when uncollapsed, it goes gray"). `theme.css` does it
  for every `PanelCard`, so never set the colour on one.
- **The header ends with the fold icon, then the button that hides the panel.**
  The fold icon folds every section, or opens them all once none is open (Tyler, 30
  Dec 2026: "replace it with this collapse and uncollapse all toggles").
  `RecordFrame` draws both; a panel with a header of its own wraps itself in
  `RecordCollapseAll` and uses `RecordCollapseAllButton`
  (`src/components/shared/collapse-all.tsx`).
- **It runs to the panel's edges.** Over an email it goes in `EmailPage`'s
  `details`, never in `above`, which is drawn at the email's width. Over a
  conversation its cards start folded.
- **A field typed on the page itself isn't repeated**, such as an email's subject.
- **A field is a line**, never a box: an icon and the name in grey, then the
  value. The rows are in `src/components/shared/property-rows.tsx`:
  `PropertyFact` only says something, `PropertyMenuRow` drops choices,
  `PropertyBoxRow` opens a small box, `PropertyDayRow` opens a calendar.
- **No line of words under the header.** How a record stands is Details' Status
  line (Tyler, 30 Dec 2026: "remove all these labels below the header. If its
  important then put it in the details block").
- **A line's "i" is after its name**, never inside the dropdown it opens.
- **No Save button.** A pick saves at once, and a typed field saves when it is
  left. Picking the current value, or leaving a field unchanged, sends nothing.
- **A name or a value never takes a second line** ("make sure it never wrap
  down to 2 rows"). Keep the words short. What still doesn't fit is cut with
  "…" and says the rest when pointed at. Several tags show as the first one and
  "+2".
- **The value is always beside its name, never under it**, at the narrowest panel
  too ("its broken when its shrink to the narrowest"). As the panel narrows, by
  its own width and never the screen's, the values go from a column to the right
  edge and dates get shorter (`PropertyDate` drops the time, then a year
  nobody would wonder about). Icons go last.

### Tables: change it in the cell

- **A column whose value Details can change is changed in its cell**, with the
  same choices and the same save (Tyler, 30 Dec 2026: "ALL tables col fields
  should be editable not just inbox table"). The cells are in
  `src/components/shared/table-cells.tsx`: `ChoiceCell`, `DayCell`, `TextCell`,
  and `BoxCell` for tags and anything with a box of its own.
- **A fact stays plain words**: the day somebody joined, a size, a count. So does
  the name, whose click opens the record.
- **Escape in a typed box throws the words away.** A field that saves when it is
  left asks `useEscaped` (`src/lib/hooks/use-escaped.ts`), because a dropdown
  closes on Escape before the field hears it.
- **A click on a cell never opens the row.** The pick shows at once and goes back
  if the save is refused, with the reason in the error toast.

### Right panel: the footer

- **Actions are in the footer, not in a ⋮ in the header.** The ⋮ is last, at the
  right, and lists every action the record has. Its dropdown opens above the
  footer, never beside it.
- **Each action in the ⋮ has an eye** that shows or hides its button in the footer,
  crossed out while it is hidden (Tyler, 31 Dec 2026: "Replace checkbox with eye icon to
  hide and unhide"). A click on the name does the action. The list has no heading.
- **The footer is always one row.** As room runs out, all the buttons change
  together: whole names with icons, whole names alone, short words with icons,
  short words alone, icons alone. An icon is never under 32px: past that the last
  shown ones leave the row and stay in the ⋮. The ⋮ always has the whole names. Measure the
  room, as `useRowFit` does; never guess it from the screen's width.
- **Use `RecordFooter`** (`src/components/shared/record-footer.tsx`): one
  `RecordAction` for each thing, and `defaults` for the ones shown at first. What
  an action asks is its `view`, drawn in the ⋮'s own box.
- **The button that finishes the job has no eye**: Save, Approve, Reject,
  Send.
- **Every footer is light grey** (`bg-muted/50`), in a panel and in a dropdown.
  `RecordFrame` and `DropdownView` draw it.
- **Under a reply box, use the same `RecordFooter`**, Send as the main button and
  nothing else shown. Icons that help write, such as Draft with AI and Attach, go
  inside the box, at the right of its last line. Send later is its own button.

### The left ⋮

- **`TabbedMenu` with `flat`**, 18.4rem wide.
- **The first tab is Settings**, never General, and the last is Widgets.
- **Toggles run edge to edge and fold** (`MenuBand`): light grey while open,
  white while folded. Each holds rows that belong together: Plans, Top row.
- **One or two odd rows get no toggle** (Tyler, 31 Dec 2026: "1 or 2 off fields should
  not be in a toggle"). They stand in the tab on their own.
- **Rows are plain**, an icon, a name and a value (`MenuViewRow`,
  `MenuChoiceRow`), with no arrow, and open inside the same box.
- **No link that leaves the dropdown** (Tyler, 31 Dec 2026: "Never put direct redirect
  links in this 3 dot dropdown"). A list, such as a dashboard's types, is a row in the
  left panel. Settings are behind the gear in the top bar.
- **Several fields about one thing are one row** that opens them all (Tyler, 31 Dec
  2026: "claims should be one button, clicking on it shows all the fields and options").
- **A form's parts are the same toggles** (`MenuBand` with `form`; Tyler, 31 Dec 2026, of
  a featured plan's Basics and What it sells: "These should be toggles with same ui").
  One `i` sits beside the toggle's name, never a second one on the first box under it. `openWhen`
  opens a folded one that holds the box stopping the save.
- **What acts on the whole record is in the footer**: Duplicate and Delete as icons on the
  left, Cancel and Save on the right.
- **A form too long for that is split into panels.** The form lists its groups
  (`MenuPanelRow`), and each opens in the same box with a back button. What is
  typed stays while moving between them, and Save, in every panel, saves them
  all. The reference is `src/components/admin/plan-view.tsx`.

### A dropdown in place of a window

- **Pieces:** `DropdownView` for one view, `QuestionView` for an "are you sure?",
  and `useDropdownAt` with `DropdownAt` to hang either from a button or a row.
  `QuestionDropdown` and `FormDropdown` find what was clicked by themselves, for a
  screen that only knows it is open.
- **One box, one width.** What a row opens takes the list's place under a back
  arrow. A second box never opens beside it. It is 20.4rem wide unless the
  dropdown it opens in is narrower.
- **It always fits the screen.** The middle scrolls; the header and the buttons
  stay in view.
- **The header is grey** (`bg-muted`), and the back button is only as wide as its
  words, so pointing at it never shades the whole line.
- **Escape and the back arrow go back one view**, and the keyboard returns to the
  row it came from. A click outside closes it, unless typed work would be lost
  or something is being sent.
- **Typed work is asked about** in the same box, "Discard changes?". Cancel
  throws it away without asking.
- **A question is never answered by accident.** The second click of a
  double-click and a held Enter do nothing.

### Arrows and lines

- **An arrow shows only while its row is pointed at** or has the keyboard ("show
  arrow on hover over only"), and always on a touch screen. Its room is kept, so
  nothing moves. Use `HOVER_ARROW` from `src/lib/layout/hover-arrow.ts` with
  `group/arrow` on the row.
- **A folded heading in a side panel keeps the line above and below it** when
  the site has those lines on. `theme.css` draws them, and draws only one where
  two headings meet. Never add a border to a heading by hand.
- **A remembered fold is right in the first frame** (`useRememberedCollapse`), so
  an arrow never turns by itself on a switch of tab.

### Check before calling it done

- Drag the panel from its narrowest to its widest: the footer stays one row, no
  line wraps, and nothing is cut without "…".
- Look at 1440, 1920 and 390 wide, in light and dark.
- Go through one dropdown with the keyboard alone.
- Count what is sent: one save for a change, none for no change. Block saving
  first on any screen that emails people.

## Three-panel guide: copy Travel's trip page

Tyler, 3 Nov 2026: "Write a section in Ui standard skill for a 3 panel ui
guide ... so that when I use this skill, the agent can copy the exact Ui
pattern we have here. If something is drastically different or has conflict
then the agent ask me to clarify."

The pattern is Travel's trip page, as Tyler shaped it on 2 and 3 Nov 2026.
Open it before building: `http://localhost:3026/trips`, then the Tokyo sample
trip. The frame is `apps/travel/src/components/travel/trip-workspace.tsx`.
Copy what is below exactly: the same pieces, sizes, order and wording. Use
judgement only where this section says to.

### When to stop and ask Tyler

Ask before writing code, with the option tool, one question per difference.
Name the screen, what this guide does, and what the other rule or screen
does. Never pick a side quietly. Ask when:

- **A rule below disagrees with this guide.** The known ones are listed under
  "Where this guide and the older rules disagree". Until Tyler answers for
  that screen, neither side wins.
- **The screen is drastically different.** Its middle panel is not a list or
  board of records, it has no single record in its left panel, it has no
  record to open on the right, or it needs a piece this guide doesn't have.
- **Copying means a second copy of a Travel file.** `notes-morph-icon.tsx`
  and `panel-bits.tsx` live only in Travel. Ask whether to move them into the
  shell's `src/components/shared/` first, so every app gets one copy, or to
  copy them into the app. `folding-menu.tsx` is already in the shell.

### The frame

- **The shell's `ThreePanels`** (`src/components/shared/three-panels.tsx`)
  with a `layoutKey` and a `place`: left is the record the page is about,
  middle is what it holds, right is the one item open (`?open=<id>`). The
  first item opens on arrival. Everything in "Three-column dashboards" above
  about widths, phones and remembered places applies unchanged.

### Left panel: the record

- **Header.** `DashboardCardTitleHeader` with the back arrow to the list, the
  record's name, then two icon buttons: the notes icon, then the ⋮.
- **Banner.** The record's cover lies behind the top of the panel at 30 out
  of 100 strength and fades into it (`BlendedBanner` in `panel-bits.tsx`).
  There is no avatar.
- **Body.** The description, written in place in the shell's editor and
  saving itself 700ms after the last letter (`SavingDocument`). Under it the
  record's own cards, such as Money.
- **Notes icon.** Lucide's NotebookPen, drawn as runs of points so it bends
  into an × while the notes show in the panel, and back when they close
  (`NotesMorphIcon` in `notes-morph-icon.tsx`, 240ms). The notes replace the
  panel's body. The header keeps the record's name and back arrow.
- **The ⋮ is the record's settings.** It is the folding menu below, opening
  to the right of the ⋮ (`align="start"`) so it covers the board, not the
  left menu. One folding row per setting, then a line, then Delete in red.
  The description isn't in it, because it is written in place. Reference:
  `trip-menu.tsx`.

### Middle panel: what the record holds

- **Tabs** are `DashboardTabs`, words only: Board, List, Calendar, Map.
- **A ⋮ after the tabs** holds the rarely used actions, such as the Bin with
  its count. It sits level with the tab names: wrap it in
  `flex items-center border-b-2 border-transparent`, the same see-through
  line every tab has. It opens to the right and is as wide as its longest
  row.
- **Toolbar**, left to right: "N selected" while cards are ticked, Mass
  select, search, any show or hide toggle (Ideas), Filter, Views, then
  "+ Add".
- **"+ Add"** is the one primary button. It opens a menu, not a form: New
  activity first, then the other ways in (Paste a booking, Add to calendar).
  New activity opens the usual New dropdown hanging from the same button,
  with the cursor in its first field. In a narrow panel the button is the +
  alone. Reference: `AddMenu` in `schedule-panel.tsx`.

### Right panel: the open item

- **Header.** `DashboardCardTitleHeader` with the item's type icon, its
  title, then the ⋮. No ×, no cog.
- **Body.** The item's notes in the shell's editor, saving themselves, with
  its picture faintly behind the top as on the left.
- **The ⋮ is the item's details and actions.** It is the folding menu: Name
  and type, When, Place, Cost, Picture and the like as folding rows, then a
  line, then Duplicate, then Delete in red. Reference: `activity-menu.tsx`.

### The one dropdown look

**Every dropdown has one spacing** (Tyler, 30 Dec 2026: "Why is all the drop
down uses slightly different padding? shouldnt they all share the same
dropdown?"), from their picture of a list to pick from:

- **A list:** rows 28px tall, 14px words, 6px inside a row and 4px round them all,
  plain words with the tick at the right. `DropdownMenu` and `Select` are drawn
  this way, so give them a width and no padding. A row made by hand wears
  `dropdownRow`, and a ghost `Button` wears `dropdownAction`
  (`src/lib/layout/dropdown-look.ts`).
- **A box of fields:** 12px on every side, which `PopoverContent` has already.
- **Never write a padding, row height or text size on one dropdown.** Change the
  shared part, so they all change.

Every ⋮ and "+ Add" menu is `FoldingMenu` from the shell's
`src/components/shared/folding-menu.tsx`, drawn like Project's task menu. It
moved there from Travel on 3 Nov 2026 so every app has the same one (Tyler:
"we still need to have all apps to be standardize"); Travel and Video use it,
and every other app gets it with its next shell merge
([docs/shell/folding-menu.md](../../../docs/shell/folding-menu.md)). Tyler, 3 Nov 2026: "every time you created a dropdown, you made
something different so all of the dropdown has slightly different ui". Never
draw a menu any other way on this pattern.

- **Width.** 294px when it has folding rows. A menu of actions alone (`fit`)
  is as wide as its longest row, at least 160px ("Too much space here").
- **Rows.** The one spacing above, normal weight, and no
  gap and no line between them ("the items dont have dividers except the
  divider that seperate the delete"; "reduce space between items a bit").
- **Folding rows** (`MenuSection`) show the name on the left, what it holds
  now on the right in muted text, and an arrow that turns as it opens. The
  fields inside line up with the row's words, and every field saves itself.
  There is no Save button.
- **One line**, edge to edge (`MenuLine`), between the folding rows and the
  actions. The actions follow it: Duplicate, then Delete in red last ("duplicate
  goes here").
- **Boxes opened from inside** (selects, date pickers, time zones, the media
  library, Unsplash) don't close the menu.
- **Delete asks first** in a `ConfirmDialog` when it can't be undone. When it
  goes to a bin it can be brought back from, it doesn't ask.
- **A ⋮ that isn't a `FoldingMenu` has the same sizes.** A settings ⋮
  (`TabbedMenu`) has 12px around its content (`grid gap-3 p-3`, but none with `flat`, whose
  headings run edge to edge), and its red row under `MenuRedLine`, with 12px on all four sides (Tyler, 30 Dec 2026: "the spacing
  and font is all different size").

### Where this guide and the older rules disagree

A screen Tyler has moved to the look of 30 Dec 2026 follows that section, and
none of these need asking about there.

Each of these is a rule in "Three-column dashboards" or "Tabs" above that
Travel's trip page breaks on purpose. On any other screen, ask Tyler which
one he wants before building:

- **Settings.** The rule above opens a settings window from a cog. Travel
  puts settings in the ⋮ folding menu, saving as you go ("change this to 3
  vertical dot and isntead of modal, make it into a dropdown").
- **The New button.** The rule above has one "New …" button opening the New
  form. Travel has "+ Add" opening a menu, with New activity first ("Rename
  the "new activity" button to "+ Add"").
- **More after the tabs.** The rule above draws More as a tab with
  `DashboardTabButton`. Travel has a ⋮ ("Replace the "More" dropdown with a 3
  vertical dot").
- **The left header's buttons.** The rule above has the pin and the cog.
  Travel has the notes icon and the ⋮.
- **The avatar.** The rule above puts an avatar at the banner's foot. Travel
  has the banner only.
- **The right header.** The rule above has the item's action icons and a cog.
  Travel has the ⋮ alone.
- **The reference.** The section above names Project's project page as the
  reference. This guide names Travel's trip page. Until Tyler settles which
  one leads, ask on every new three-panel screen.

## Controls and forms

| Size | Height |
| --- | ---: |
| Extra small | 24px (`h-6`) |
| Small | 28px (`h-7`) |
| Default | 32px (`h-8`) |
| Large | 36px (`h-9`) |

- Inputs, selects, tabs, and standard buttons stay 32px at every breakpoint.
  Modal footer buttons are the deliberate 36px exception.
- Use component size props. Do not override control heights at call sites or
  add responsive height changes.
- Use one primary button per action group. Use `outline` for secondary actions,
  `ghost` for low-emphasis actions, and destructive styling only for actions
  that remove data.
- Icon-only buttons need an `aria-label` and no tooltip that only repeats it (Tyler,
  30 Dec 2026: "remove tooltips from buttons"). Use `DisabledReason` for a disabled
  control's explanation.
- Help text is not a hover hint: it is behind an "i" and opens on a click (see
  Shared building blocks). A hover hint only finishes words that were cut, or says
  what the button itself can't.
- Every hover hint is the shared shadcn `Tooltip`, never a native `title`
  attribute. Tyler, 13 Oct 2026: "tooltips should be using shadcn ui". A
  `title` draws the browser's own grey box, late and in its own font, and never
  shows on a disabled button. A component prop called `title` (a table, card or
  dialog heading) and an `<iframe title>` are names, not hovers, and stay.
- Use `SettingsIcon` for edit, `Trash2Icon` for delete, `PlusIcon` for add, and
  `Loader2Icon` for loading. Do not use a pencil icon for edit.
- Every field has a visible label linked with `id` and `htmlFor`.
- Use `gap-2` from label to control, `gap-4` between fields, and `gap-6` between
  cards in a modal body.
- Short fields may sit side by side on desktop and stack on mobile. Inputs and
  textareas fill their row; selects are content-width on desktop.
- Textareas start at one row and grow with content. Use the shared `Textarea`.
- Each checkbox or switch gets its own row.
- Validation runs when the field is left or when the action is attempted. Keep
  the action enabled, mark the field with `aria-invalid`, preserve the entered
  value, and report the problem through `src/lib/toast/error-toast.ts`.

## Settings

Tyler, 9 Oct 2026, about Pomoder's own admin settings page: "This settings
page should be here and it has to be auto save." "Here" is the App settings
card in the rail on `/admin/settings`.

- **An app's own settings live in Settings → App settings.** Each group is a
  tab the app lists in `settings.tabs` in its `src/app/options.ts`
  (`defineSettingsTab` from `src/lib/settings-tab.ts`), so it shows in the rail
  under App settings at `/admin/settings/<id>`. Never a page of its own such as
  `/admin/<app>-settings`, and never a card stacked on a page somewhere else.
  The rail saying "This app has no settings of its own." while the app has
  settings is this rule broken.
- **Settings save themselves. There is no Save button.** A change saves 700ms
  after the last edit, at once when a field is left or Enter is pressed, and a
  switch or a pick saves the moment it changes. The page header says
  Saving…, Saved or Not saved, through `useReportedSaveStatus` from
  `src/components/settings/use-reported-save-status.ts`, the way
  `src/components/settings/ai-settings.tsx` does for a pasted key.
  `docs/shell/settings-saving.md` is the shell's side of the same rule.
- **A refused save keeps what was typed** and says why in the error toast. A
  value that fails its check is marked `aria-invalid` and not sent.
- **Moving between Settings tabs never shows a load.** Tyler, 9 Oct 2026:
  "why is there a load when i click through the tabs? make sure you follow
  shell patterns". The shell's own tabs draw from the settings record the
  shell layout already holds, and write each edit into it before the save goes
  out (`src/components/shell/shell-layout.tsx`). An app's tab does the same:
  read its settings from the server once per page, hold them in memory, put
  every edit into the held copy as it is made (and take it back out if the
  save is refused), and draw from it on every later open. The first open of
  the first tab may show one loading row, because the shell gives an app's tab
  no loader. `src/components/pomodoro/admin-settings-tabs.tsx` in Pomoder is
  the reference.
- **Only a destructive step asks first.** Removing a saved key or deleting a
  record goes through the shared confirm dialog. Nothing else on a Settings tab
  waits for a button.

## Tabs

- Use the shared segmented `Tabs` style: a muted container with a raised active
  tab.
- The list may fill available width, but triggers stay content-width.
- Tabs in a dashboard card header have words only and no icons (Tyler, 25 Sep
  2026).
- **In a three-column dashboard, the site decides.** A panel header's tabs
  are `DashboardTabs`, drawn as these pills or underlined as Settings →
  Styling → Dashboard tabs says, pills by default (Tyler, 20 Oct 2026; see
  Three-column dashboards). Elsewhere, tabs are pills, and no other screen
  draws underline or plain-text tabs.
- **One exception outside a dashboard: Video's Extras box** in the AI clip
  panel (Clothing, Backdrop, Props, Hair and makeup) uses underlined tabs with
  the search as a magnifying glass at the row's right end. Tyler asked for it
  on 19 Oct 2026 by pointing at the Project tabs ("use this type of tabs"). It
  is `apps/video/src/components/video-editor/ai-clip-extras.tsx`.
- **A second exception: the Directory's public Events and Deals pages.** The
  row over the Events list (Upcoming and Past, the dates dropdown, List,
  Month and Map, with the category dropdown) and the row over the Deals grid
  (Any time, On now, Ending soon, then the filter buttons) are underlined tabs
  on one long divider,
  with the sliding line. Tyler drew both pages that way on 25 Nov 2026. They
  are links, built from `apps/directory/src/components/directory/public/line-tabs.tsx`;
  no other public screen draws them.
- **The project page's tasks header (List, Board, Calendar, Timeline, More)
  has the one bottom line that names its own shade**
  (`border-b-muted-foreground/10`, `project-tasks-panel.tsx`). At the Divider
  lines setting Tyler keeps (5), it vanished against the List's grey table
  header; he asked for that line alone to show and every other line to stay as
  it was (19 Oct 2026: "revert to the way it was but make that header divider
  appear"). No other border copies it.

## Tables

- Use `src/components/shared/dashboard-table.tsx`, the primitives in
  `src/components/ui/table.tsx`, and `TableSurface`. The reference screen is
  `src/components/admin/admin-users-dashboard.tsx`.
- Every table has a selection checkbox first, sortable data columns, and an
  actions column last. Selection and actions are not sortable. A three-column dashboard's
  middle list hides its checkboxes behind Mass select instead (see
  Three-column dashboards).
- The header checkbox selects all visible rows and shows an indeterminate state
  when only some are selected.
- Use `TableSortButton` with `useTableSort`; do not build a separate sorting
  rule in each screen.
- Use a 40px header, `px-5 py-2` cells, a muted header, and the shared rounded
  surface.
  The header's bottom line is the shell's, drawn once; see "One edge, one line,
  one strength" above before touching any line near it.
- The main title is interactive. If it opens a detail or edit view, pass that
  same action to `TableRow` as `rowAction`.
- Mark the actions cell with `column="actions"` so a row click never steals a
  click intended for a row control.
- Row actions end with a Settings button and then a Delete button.
- Toolbar order is: multi-row actions, search, filters, secondary actions, then
  the single primary create action.
- A multi-row change is one server request. Return completed and skipped ids,
  then describe the result with `src/lib/format/bulk-result.ts`.
- Cap or clamp long text. Use horizontal scrolling only for real table
  overflow, and hide low-priority columns on narrow screens.
- Rows grouped under headings use `TableGroupRow` from
  `src/components/ui/table.tsx`, never a hand-styled `TableRow` with its own
  band, lines or padding.
- Loading, empty, error, populated, and pagination states stay inside the table
  surface.

## Modals

**Windows are being replaced by dropdowns**, one dashboard at a time (Tyler, 30
Dec 2026: "I want all modals to be dropdowns"). On a screen that has moved, build
no window: see "Side panels and dropdowns: the look of 30 Dec 2026". The rules
below are for the windows that are left.

- Use shared `Dialog` for forms and the shared confirmation dialog for
  destructive actions. Do not nest modals.
- Form windows use `DialogContent variant="admin"` from
  `src/components/ui/dialog.tsx`.
- Use `DialogHeader`, `DialogBody`, and `DialogFooter`; do not create a second
  modal shell or close button.
- A `<form>` that wraps `DialogBody` and `DialogFooter` carries
  `className="flex min-h-0 flex-1 flex-col"`. Without it the body never
  scrolls: a tall window runs off the bottom of the screen and takes the
  footer buttons with it.
- Every logical body section is a `Card size="sm"`. Put its title in
  `CardHeader` and its fields in `CardContent className="grid gap-4"`.
- Footer order is Delete at far left when present, then Cancel, then the primary
  action. Editing uses “Save changes”; creation uses “Create <thing>”. A
  read-only window ends with one “Done” button.
- Use `src/components/ui/form-dialog.tsx` when a window holds typed work. Pass
  `dirty` and `busy`, and wire Cancel through its `requestClose` callback.
- Report failures through the persistent error toast. **Nothing pops up when
  something works** (Tyler, 10 Nov 2026: "Remove all success toast", "All of
  trade and shell too"): the changed screen is the answer. That includes a
  toast carrying an Undo button (Tyler, 11 Nov 2026: "remove them"); a bin
  is the way back. Something only
  partly done says the part that was not done, in the error toast. Trade's
  `workspace/docs/screens/no-success-toasts.md` has the cases.
- A record with several tabs opens from its list and keeps the open record in
  `?open=<id>`. `src/lib/hooks/use-open-from-link.ts` owns that address behavior.
- Preserve Escape, focus trapping, focus restoration, and accessible titles.

## Scrolling and loading

- Use `src/components/ui/scroll-area.tsx`; do not create raw `overflow-auto` or
  nested scrolling regions.
- Do not use skeletons or shimmer placeholders.
- Route data loads before the page renders. A surface that refreshes on its own
  keeps its real frame and uses `src/components/ui/loading-row.tsx` or a small
  centered `Loader2Icon`.
- Every data surface has intentional loading, empty, error, and populated
  states. Explain failures and how to retry.

## Accessibility and verification

- Use semantic elements, keyboard interaction, visible focus, sufficient
  contrast, and reduced-motion support.
- Do not communicate state with color alone. Associate field errors with their
  controls.
- Check loading, empty, error, disabled, success, long-content, narrow-screen,
  dark-theme, and keyboard behavior when relevant.
- Validate changed browser workflows in the running app and inspect console and
  failed network requests before reporting them complete.
