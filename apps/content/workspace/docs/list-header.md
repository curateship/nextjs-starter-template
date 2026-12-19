# A list's header

Every list on a dashboard in Content has one header, built the same way
(`ListHeader` in `src/components/content-app/list-header.tsx`). It is the
shell's `CrmListHeader`, unchanged, with search, the dropdowns and Select
moved. The task is `workspace/tasks/Misc/misc.md`.

Tyler, 27 Nov 2026: "Make all the search field into icon like this", "Move all
the mass select button to here" (the project's ⋮), "This should be on the
right side after search icon (same goes for other tabs too)" (of "All items ⌄
Every kind ⌄"), "All buttons should look like this" (the outlined Select,
Filter and Views), and of where it applies: "All dashboard has it including
projects".

## Left to right

- **On the left:** the list's tabs or name. On a project's page, the arrow
  back and Content, Research and Promote.
- **The search icon**, the shell's `SearchToggle`. Pressed, it opens into the
  box. It stays open while something is typed; Escape empties and closes it.
  Typing waits 300ms before the list is asked again, as the box always did.
- **The dropdowns**, right after it: on a project's page the tab's own
  (Promote's "Reddit · Commenting"), then the list's own (a network's "Which
  list", Research's lists, Content's kind and Status).
- **Then** Filter, Views, the list's other buttons and its New button. In a
  narrow header Post ideas and Article ideas are the light bulb alone, named
  in the tooltip, so the ⋮ stays in view.
- **The ⋮ last.** On a project's page it is the project's ⋮
  ([projects-dashboard.md](projects-dashboard.md), "The ⋮").

## Select and Jobs are in the ⋮

- **Select** is no button of its own. On a project's page it is the first of
  the actions on the project ⋮'s General tab, above Pin, and says Hide
  select while rows are ticked. On any other dashboard it is the first row of
  the list's own ⋮ (the Projects list's "More for projects", Anti Detect
  Phones' "More for phones"). The "N selected" menu stays in the header while
  rows are ticked.
- **Jobs**, with how many run or wait, is the next action on General (Tyler,
  27 Nov 2026: "Move jobs button here"), on every network that has a Jobs
  window: Reddit, Medium, X, LinkedIn, YouTube, Instagram, TikTok and
  Threads.
- **Content's Bin** and **YouTube's description templates** are tabs of the
  project's ⋮ too ([archive.md](archive.md), `youtube/youtube-module.md`).

## Every button has a line round it

The shell's header gives every ghost button a light grey line and a white
fill. A toolbar drawn outside it, as Anti Detect's Phones, takes the same look
from `OUTLINED_TOOLBAR`. The New button stays filled.

## How a dropdown lands after the search icon

A list's own dropdown can be handed to the header as `choices`, or drawn
anywhere inside it wrapped in `HeaderChoice`, which moves it there. A network
module hands its "Which list" dropdown down with its tabs, as it always did,
so its many headers did not need rewriting. Outside a `ListHeader` it draws
where it stands.

YouTube's and the phone apps' lists draw `ListHeader` above their table like
every other list (Tyler, 27 Nov 2026: "fix ui for promote dashboard"). Their
selection, Clear and Call off or Skip, sits where the "N selected" menu does,
while Select is on from the project's ⋮.

## Moving between a project's tabs

Each of Content, Research and Promote draws its own columns, so a press draws
a new header (Tyler, 27 Nov 2026: "why does cliucking on promote flashes the
page. and the overview amount kept flashing as well"). Three things keep that
from showing:

- **The header is there while the list is read.** YouTube's and Instagram's
  lists drew only "Reading this project's YouTube videos" for about 100ms,
  with no header; they draw the header first now.
- **Overview's count is remembered** (`projects-left.tsx`), so the left
  panel's Dashboards block never shows "Overview" without its number while
  the widget layout is read again.
- **The line under Content, Research or Promote slides** from where the last
  header's was to the tab pressed, as one line (`project-tabs.tsx`; how, in
  `projects-dashboard.md`).

The left panel is drawn again too, from what it last read, and measured frame
by frame it looks the same before, during and after a press.

## One table for every list

Every list in Content is the shell's `CrmTable` (`src/components/crm/crm-table.tsx`):
no frame or toolbar of its own, since the panel and `ListHeader` are both,
rows with the open bar and the name grey until pointed at or open, and the
row's buttons last. Tyler, 1 Dec 2026, after a double line and then a darker
line under YouTube's header: "why not make all the tables share the same
styling?", then "1" (move them all).

- **What moved:** YouTube's and the phone apps' posts and the phone apps'
  comments (`youtube-posts-table.tsx`, `app-tables.tsx`), Reddit's Sent
  (`comments-dashboard.tsx`), Failed (`failed-table.tsx`), Today's posts and
  replies (`today-dashboard.tsx`) and the Jobs window (`jobs-dashboard.tsx`).
  They were the shell's `DashboardTable`, an admin page's table with its own
  frame, toolbar and pager, from Promo before the three-panel dashboards.
  Content hid the toolbar and the frame from outside, and each patch leaked:
  the hidden toolbar drew a second line under the header, and the frame's top
  edge a darker one. Both patches are gone with it.
- **Select:** YouTube's and the phone apps' lists take their tick boxes from
  Select in the project's ⋮, as every list there does. Sent, Failed, Today
  and Jobs keep theirs showing, as they did.
- **No pager:** a list scrolls, and a long one draws a page's worth (the
  rows-per-page setting) with "Show N more" under it (`useShowMore` in
  `src/components/content-app/show-more.tsx`).
- **Folded lines:** where a narrow list hides columns, Sent, Failed, Today and
  Jobs keep them as muted lines under the row's name (`TitledCell` in
  `src/components/social/titled-cell.tsx`, drawn as `MainCell` is).
- **Buttons that cannot be pressed now are left off,** not greyed: Status
  says why (Editing, Deleting, Reading now).
- **The Jobs window** keeps its list in a card, the window's sections being
  cards, with its tabs and the button for ticked jobs on the line above.
- **The main column is at least 160px** (`min-w-40`), as on every other list:
  the shell's `main` heading is 320px at least, which made each moved list
  scroll sideways on a phone.
- **On a phone** YouTube's and the phone apps' Views and Sent's Voice example
  are left out, the only columns that did not fit at 390.
- **Measured:** no list scrolls sideways at 1920, 1440, 1280 or 390 (the
  table no wider than its box), the moved ones and Accounts, Flow and
  Reddit's posts beside them.

Measured at 2× under a project's header: every tab with a table under it
(Promote's YouTube and Reddit, Accounts, Flow) has the same line, shade 245 of
255, then the heading's grey. Tabs with no table under the header (Content's
grid, X's posts, Assets' cards) keep the header's own lighter line, 251, the
shell's header border.

## Narrow headers

The dropdowns cut their words short with "…" before anything is pushed off
the edge: down to 56px in a header under 768px wide, as on a phone, and 96px
otherwise.

Content's two dropdowns, the kind and Status, have an icon for each choice
(`content-kind-menu.tsx`). In a header under 768px wide they show the icon
alone: both of their words start with "All", so cut to 56px they read "A…"
and "A…" and could not be told apart. The words stay in the list that opens
and in what a screen reader says. On a phone they are the icon with no arrow
and never narrower than it (38px): with the arrow they were squeezed to 31px of
their 44 (polish batch 15).

On a phone a project's page gives the arrow back and its tab's dropdown at
least 88px, the arrow and the dropdown at its narrowest, and lets them give way
before anything on the right (`project-header-lead.tsx`, `shrink-[100]`). At
390 they were squeezed to 57px and drawn under the search button, while the
right side's dropdowns never gave way. The Content tab passes the lead straight
to the header, with no box of its own. Measured at 390 on Content, Promote,
Accounts, Assets and Flow, no two buttons overlap and none is clipped.

While one of these is its icon alone, pointing at it names the choice in the
shared tooltip; with its words showing there is no tooltip, which would only
say them again (30 Nov 2026).

The same icon dropdown (`IconChoiceMenu`) is used where a word read "F…" or
"Y." on a phone (polish, 28 Nov 2026):

- **A tally's tabs, time, Months and Runs dropdowns** ([tools.md](tools.md)).
  The tabs and the time are `wordsAlone`: their words show from a 576px
  header with no icon, since the icon says no more than the word, and under
  that each is its icon alone.
- **Research's list:** Found videos and Hooks, each with its icon and
  count.
- **Promote's network:** each network with its logo (`NETWORK_ICONS` in
  `src/lib/social/network-icons.tsx`), whenever every choice of a tab's own
  dropdown has an icon (`ProjectSubChoice`).
- **A project's tab dropdown** (Content, Promote, Accounts, Assets, Flow),
  below a 1500px window: Content's layers, Promote's megaphone, Accounts'
  people, Assets' shapes and Flow's flow icon (`TAB_ICONS` in
  `project-top.tsx`). At 390 it read "C…" and "P." until 5 Dec 2026.
- **Accounts' network filter:** All networks with the layers icon, then each
  network with its logo (`network-panes.tsx`). At 390 it read "All …".
- **YT Channel Tracker's tally:** its Videos / Months / Runs dropdown under
  768px, Long videos or Shorts, and Sort (`tools.md`).
- **New post** on every network shows "+" alone under 768px, as Add and
  Reddit's New post already did.
- **A network's lists opened from the Commenting block** are tabs from 768px
  and the "Which list" dropdown below it, in the tabs' place: six tabs ran
  off a phone's edge ("Sk", and Keywords past it).
- **An empty table's line** stays inside the part of the table on screen and
  wraps (`InView` in `src/components/content-app/empty-line.tsx`). A table
  wider than a phone made its empty line as wide as the table, so "Nothing
  uploaded to YouTube…" ran off the right edge. The line sits in the list's
  own `@container`.

## Not changed

- **The shell's own dashboards** (Admin, CRM, Automations) keep the search box
  and the Select button. They are shell files, which an app never edits; the
  change belongs in the shell (workspace-4).
- **Lists without a header of this kind** that had a search box (Carousels,
  Actors, Video's projects and exports, Reddit's comments) now have the search
  icon too.
- **LinkedIn People's Requests waiting** keeps its Mass select button: it sits
  on a section of the right panel, not on a list's header.
- **Medium, X and LinkedIn's Commenting** keep a ⋮ of their own beside the
  project's, holding Search every keyword now, ideas, the AI spend and what is
  hidden. Only Jobs moved out of it.
