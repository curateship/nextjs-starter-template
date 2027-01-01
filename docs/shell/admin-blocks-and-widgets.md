# An app's own Admin blocks and widgets

An app adds "/" blocks to the Admin dashboard's left page, and widgets to its
Overview, from its own `src/app/options.ts`. It never edits a shell file to do
it. Tyler asked for this on 8 Nov 2026: "We also need to build it in a way
that each individual app can add its own block and widget without having to
modify shell". What the Admin dashboard is, panel by panel, is in the shell's
`apps/shell/workspace/docs/ui/admin.md`.

## What an app writes

Two lists under `admin` in the app's options, one entry per block or widget:

```ts
// src/app/options.ts
import { CalendarIcon, PlaneIcon } from "lucide-react"
import type { AppOptions } from "@/lib/app-options"

export const appOptions: AppOptions = {
  admin: {
    blocks: [
      { key: "trips-today", label: "Trips today", icon: PlaneIcon, load: () => import("./admin/trips-today") },
    ],
    widgets: [
      { key: "bookings", label: "Bookings", icon: CalendarIcon, load: () => import("./admin/bookings-widget") },
    ],
  },
}
```

- **`key`:** lower-case letters, digits and single dashes, starting with a
  letter. It names what is saved: a block on a page, or a widget in the
  Overview layout. Changing it later loses every one already placed.
- **`label` and `icon`:** the "/" row or the widget's heading, and its
  lucide icon.
- **`load`:** a function returning an import of the file whose default export
  is the component. It is a pointer, never the component itself, for the same
  reason a Settings tab's `panel` is: the component reads its figures through
  `@/lib/api/*`, and the options are reachable from the server. The file is
  fetched the first time the block or widget shows.

## What the component gets

```tsx
// src/app/admin/bookings-widget.tsx
import type { AdminAdditionProps } from "@/lib/admin-dashboard/admin-additions"

export default function BookingsWidget({ days }: AdminAdditionProps) {
  // Read the app's own figures for the range, through its own src/lib/api/ reader.
}
```

- **`days`** is the Date range picked in the Admin ⋮'s Settings tab: 1, 7,
  30, 90 or 365.
- **It reads its own data** through a server function the app declares in
  `src/lib/api/`, never in `src/app/`, because the guard test only walks
  `src/lib/api` (`shell-and-apps.md`).
- **A member's name** can be `MemberName` from
  `components/admin-dashboard/admin-parts.tsx`, which opens that person in
  Users. `SideRows` (`components/shared/notes/side-rows.tsx`) draws the
  narrow rows the shell's own lists use.
- **A widget** sits in the shell's `WidgetCard`, with its label, icon and the
  widget's ⋮ on the heading, and scrolls inside the card. Draw only what goes
  on the white tile.
- **A block** sits in the shell's `BlockCard`, which folds by its title and
  has Delete block in its ⋮. The card stops at 28rem tall, except while a
  `SideRows` list in it is opened by "Show all": then the block grows down to
  the list's last row and the panel scrolls (Tyler, 18 Nov 2026: "this here
  doesnt extend down and show all"). "Show fewer" brings the cap back.
  A Dashboards block (`DashboardsRows`) is never capped: every row always
  shows, because a row cut off at the bottom cannot be reached at all. The
  Listings dashboard's 18 rows needed 622px and lost its last six to the cap
  until 24 Nov 2026 (Tyler: "where is needs work? dont see it").
- **One that throws** says "This widget could not be drawn." or "This block
  could not be drawn." in its own card, and the rest of the dashboard
  carries on.

An empty spot's "Add a widget" menu hangs from the words in its middle, not
from the whole dashed box. A spot in a one-row Overview is as tall as the
screen, and a menu hung from the box had no room above or below it, so it
opened off the top of the screen (25 Nov 2026, `EmptySpot` in
`src/components/shared/widgets/widget-menus.tsx`). Pressing anywhere in the
box still opens it.

## A widget's own height

On a wide Overview with two rows, a top widget's bottom edge is dragged up or
down to change that widget's height (Tyler, 26 Dec 2026: "for widgets, I want
to be able to drag vertically ... to change the height of the widget", then
"just that widget"). It works on Admin's Overview, the CRM's, and any grid an
app draws with `WidgetGrid`.

- **What moves:** the widget dragged and the one under it, which takes the
  rest. Widgets in the other columns stay as they are, and Overview still fits
  one screen with no page scroll.
- **Different numbers of columns:** with 2 on top and 3 below, the middle one
  sits under both top widgets, so no single widget can move alone. The whole
  row moves together instead.
- **Where to grab it:** the gap under the widget, at least 12px of it whatever
  the gutter is set to. A short grey bar shows there while the mouse is on it.
- **How far it goes:** from a tenth to nine tenths of the height, and never
  under 176px (11rem) for either widget, which is a card's heading and the
  biggest figures any widget puts under it.
- **Back to half:** a double-click on the gap. Escape during a drag puts the
  widget back where it was.
- **With the keyboard:** Tab to the gap, then the up and down arrows.
- **Changing a row's columns** puts every height back to half and every column
  back to even, since other widgets then sit over each other. Placing or
  removing a widget keeps both.
- **Narrow, or a phone:** the widgets stack at their own height, with nothing
  to drag. A saved height waits for the wide screen.
- **What is saved:** `topShares` in the layout, one number out of 100 for each
  column, and left out while every widget is at half. No migration was needed,
  since a layout is one JSON value. One drag is one save, when it is let go.

A widget has to cope with being 176px tall. Its body scrolls in a `ScrollArea`
or shrinks, or its foot is cut off where nobody can reach it.

## A column's own width

On a wide Overview, the gap between two columns is dragged left or right to
make the whole column wider or narrower (Tyler, 26 Dec 2026: "I want to be able
to drag horizontally too but I think it wouldnt work with individual widget but
rather the whole col. So just make it drag whole col"). It works wherever the
height does, and with one row as well.

- **What moves:** the column before the gap, top and bottom widget together,
  and the column after it, which takes the rest. Any other columns stay as they
  are, and so do the heights.
- **Different numbers of columns:** with 2 on top and 3 below, no column runs
  through both rows, so each row has widths of its own and its gaps move only
  that row.
- **Where to grab it:** anywhere down the gap. When the gutter is under 12px,
  the rest of the 12px is on the column after it, because the one before has
  its widgets' scroll bars along that edge.
- **How far it goes:** 320px (20rem) for either column, about a phone's width,
  which every widget already has to fit. Where even columns are not much wider
  than that, it is three quarters of an even one, so 3 or 4 columns still move
  on a laptop. The least holds on a smaller screen too, so a column dragged
  narrow on a big one is not squeezed further.
- **Back to even:** a double-click on the gap evens the two columns beside it.
  Escape, the left and right arrows, and the narrow layout work as they do for
  a height.
- **What is saved:** `columnShares` in the layout, each column's width out of
  100. It is one list while the rows have the same number of columns, two when
  they do not, and left out while every column is even.

Both edges are `src/components/shared/widgets/widget-edge-handle.tsx`, and the
rules are in `src/lib/admin-dashboard/overview-widgets.ts`.

## Widgets on the CRM's Overview

The CRM dashboard has an Overview of widgets too, laid out as Admin's (Tyler,
8 Nov 2026: "We need to get the CRM dashboard up to date with the new admin
dashboard. We dont have any CRM widgets so lets leave it empty for now"). The
shell's own there are four about the Inbox (Unread, Waiting on you, Mail per
day, Time to first answer; 25 Nov 2026, the app's
`workspace/docs/crm/inbox-and-leads.md`), and an app adds its own beside them,
in the same shape under `crm`:

```ts
export const appOptions: AppOptions = {
  crm: {
    widgets: [
      { key: "deals-won", label: "Deals won", icon: TrophyIcon, load: () => import("./crm/deals-won-widget") },
    ],
  },
}
```

A CRM widget gets the same props. The CRM has no Date range of its own, so
`days` is always the default range, 30. Its layout is kept apart from
Admin's (`admin_widget_layouts`, board `crm`), and its keys only have to
differ from each other.

## A grid of an app's own

An app can draw the same grid of widgets on a dashboard of its own, with its
own list of widgets and its own place to keep the layout. Trade's dashboard
is the first (8 Nov 2026): its six trading widgets, with the layout kept per
account rather than per site.

```tsx
const store: WidgetStore = { load: loadMyLayout, save: saveMyLayout, message: myErrorMessage }
const widgets = useWidgetLayout(store, seedFromTheRoute)

<WidgetGrid offer={{ choices: MY_WIDGETS }} layout={widgets.layout} onChange={widgets.change}
  drawWidget={(id) => <MyWidget id={id} />} />
<WidgetSettings offer={{ choices: MY_WIDGETS }} layout={widgets.layout} error={widgets.error}
  onRetry={widgets.retry} onChange={widgets.change} />
```

- **`offer`** goes where `board` would: the widgets offered in the Widgets
  tab and an empty spot, and, as `none`, what an empty list says. Exactly one of `board` and `offer` is given.
- **`drawWidget`** draws every widget of an offer. There are no app widgets
  loaded by key on a grid of its own, so an id it does not draw shows as an
  empty spot.
- **The layout** has the same shape and rules: `cleanWidgetLayout`,
  `placeWidget`, `setRowColumns` and `widgetsShown` in
  `src/lib/admin-dashboard/overview-widgets.ts` work on it as they do on
  Admin's. The app's server cleans what it stores with `cleanWidgetLayout`
  and its own list of ids. The save's input check has to spread
  `...widgetSizeFields` beside `top` and `bottom`, because it drops any field
  it does not name, and a dragged widget or column would then jump back to even
  the moment it was let go. The type check cannot see a save that forgot them,
  so an app with a grid of its own keeps a `widget-size-saves.test.ts` beside
  its server functions, which sends a dragged layout through every such save.
- **A widget's ⋮** (`WidgetMenu`, drawn as `<WidgetMenu title={label} />`)
  holds the widget's own options, then, under a line, Manage widgets (Tyler,
  10 Nov 2026: "remove the widget management out of the widget itself ... and
  replace it with filter", the period and dates "into the dotted dropdown",
  then "replace delete widget with 'Manage widgets' link that opens up the
  left top header widget tab"). Swapping, placing and removing a widget
  happen only in the left panel's Widgets tab.
  - **Options** are handed over with `WidgetMenuOptions` from
    `widget-card.tsx`. They are drawn inside the ⋮, so they are rows and
    fields that apply at once (a filter's groups, a period's presets and
    dates), never a button that opens a box of its own. Outside a widget card
    `WidgetMenuOptions` draws nothing.
  - **Manage widgets** shows the left panel (opens it when shut, switches to
    its pill when narrow, through `useShowLeftPanel` from `three-panels.tsx`)
    and opens its ⋮ at Widgets. The dashboard provides what that does with
    `ManageWidgetsProvider` from `widget-menus.tsx`, holding its left ⋮ with
    `useTabbedMenuState()` from `tabbed-menu.tsx` and calling
    `openAt("widgets")`. A frame of the app's own provides
    `ShowLeftPanelProvider`. Without a provider the row is left out, and a ⋮
    with neither options nor Manage widgets is not drawn.
- **A widget's other buttons**, such as a link, go in the card's heading
  beside its ⋮ through `WidgetHeadingActions` from `widget-card.tsx` (Tyler,
  8 Nov 2026: "move the buttons here"). Outside a widget card it draws them
  where it is. A heading too narrow for them puts them and the ⋮ on a second
  line under the name.
- **Spacing and lines:** widgets sit the site's gutter apart (`pageGutter`,
  Admin → Styling), and a table's heading row inside a widget's or a
  block's tile is the tile's colour with the Divider lines colour alone as
  its line (8 Nov 2026).
- **The store** answers each save with the layout as stored, the way
  Admin's does, and its `message` turns a failure into words for the error
  row and the toast.

## What the shell does with them

- **The "/" list** on the Admin page offers the shell's Plans, then the
  app's blocks, under Advanced blocks. An app block's saved node name comes
  from its key (`trip-count` is `noteAdminAppTripCount`), so the app never
  names one, and the server keeps it on a saved page because it reads the
  same keys.
- **The Widgets tab** of the Admin ⋮ and an empty spot's "Add a widget"
  offer the shell's nine widgets, then the app's. An app widget is stored in the layout as `app:<key>`. If the app
  later drops it, its spot reads as Empty.
- **Refused out loud:** a key the shell already uses (the blocks `sections`
  and `plans`; the nine widget ids in `overview-widgets.ts`), a key used
  twice, or one that is not plain. The Admin dashboard fails to load with the reason,
  the way a clashing Settings tab does, rather than one quietly never
  showing.
- **With nothing set,** the dashboard is the shell's alone. The shell's own
  `src/app/options.ts` stays empty.

## Where it lives

- The entry's type and the key checks: `src/lib/admin-dashboard/admin-additions.ts`.
- The option and its readers, `appAdminBlocks` and `appAdminWidgets`:
  `src/lib/app-options.ts`.
- Blocks: `adminBlocks()` in `src/components/admin-dashboard/admin-blocks.tsx`,
  and the names the server cleans a page with, `adminPageBlockTypes()` in
  `src/lib/admin-dashboard/admin-page.ts`.
- Widgets: `widgetChoices()` in `src/lib/admin-dashboard/overview-widgets.ts`,
  drawn by `src/components/admin-dashboard/overview-tab.tsx`.
- Tests: `src/lib/admin-dashboard/admin-additions.test.ts`.
