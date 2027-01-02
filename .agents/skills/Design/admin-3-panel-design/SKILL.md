---
name: admin-3-panel-design
description: "Admin - 3 panel design. Turns a chosen dashboard into the shell's three-panel design by handing its records to the shared pieces in shared/three-panel (rebuilt 31 Dec 2026): a left panel with a page of blocks under a cover and a fixed Dashboards block, a middle list with tabs, search, Select, Filter, New and a column ⋮, a right record whose fields are lines in Details with its buttons and ⋮ in the footer, one Needs you tab, and an Overview of widgets. Use when Tyler asks to apply, copy or transform a dashboard into this 3 panel design, or names this skill."
---

# Admin - 3 panel design

A dashboard in this design is a left panel, a middle list and the open record. The
shell draws all of it. A dashboard hands over its records, its words and what can be
done to them, so a change to one shared piece reaches every dashboard (Tyler, 31 Dec
2026: "We need all 3 panels dashboard to share the Ui so one change for one changes
for all").

**Never draw one of these parts by hand.** A gap in a piece is fixed in the shell,
never around it in an app.

Read these first and follow them:

- `.agents/skills/Ui-standards/SKILL.md`, the one UI standard. Its section "Side
  panels and dropdowns: the look of 30 Dec 2026" sets how everything here looks.
- `docs/shell/three-panel-pieces.md`: every piece, its file and its rules.
- `docs/shell/three-column-dashboards.md`: how panels size, fold and remember.
- `apps/shell/workspace/docs/ui/dropdowns-that-replaced-windows.md`: how a dropdown
  behaves.
- The target app's `CLAUDE.md`, and `.agents/skills/unslop/SKILL.md` for every word
  on screen and in the docs.

Where this file and the UI standard disagree, ask Tyler. Do not pick one quietly.

## The dashboard to copy

Directory's **Jobs** is the smallest one that uses every piece. Read it whole before
building:

- `apps/directory/src/components/jobs/jobs-dashboard/jobs-dashboard.tsx`: the frame.
- `sections/jobs-section.tsx` beside it: a list, its tabs, Needs you, Select and Filter.
- `job-record.tsx`: the open record.
- `new-job-dropdown.tsx`: the New button.
- `jobs-overview.tsx`: Overview.
- `apps/directory/src/lib/jobs/jobs-dashboard-search.ts` and
  `jobs-dashboard-page.ts`: the address, and what the left panel saves.

For the rest: Admin's Users (`apps/shell/src/components/admin-dashboard/`), and the
CRM's Inbox for a record with a reply box (`apps/shell/src/components/crm/`).

## Which piece draws what

Files are in `src/components/shared/three-panel/`, unless the line says otherwise.
`shared/` means `src/components/shared/`.

| Part | Piece | File |
| --- | --- | --- |
| The whole dashboard: three panels, address, last place | `useDashboard`, `ThreePanelDashboard` | `dashboard.tsx` |
| Left panel: header, + and ⋮, page, cover | drawn by the frame | `page-panel.tsx` |
| The rows on the left | `dashboardsBlock` | `dashboards-block.tsx` |
| A row in the left ⋮ | `MenuBand`, `MenuViewRow`, `MenuChoiceRow` | `shared/notes/menu-views.tsx` |
| Middle: header, table, column ⋮, pages, right-click | `useRecordsList`, `RecordsList` | `records-list.tsx` |
| Tabs of one list | `DashboardTabs` | `shared/dashboard-tabs.tsx` |
| Tabs that are other lists too, with a ⋮ for the rest | `ListTabs` | `list-tabs.tsx` |
| Filter | `FilterPopover`, `FilterChoice` | `shared/filter-popover.tsx`, `filter-choice.tsx` |
| A value changed in the table | `ChoiceCell`, `DayCell`, `TextCell`, `BoxCell`, `LinkCell`, `NoneCell` | `shared/table-cells.tsx` |
| New | `NewRecord`, `NewText`, `NewChoice`, `NewQuestion` | `new-record.tsx` |
| What can be done to a record | `useRecordWork`, `pageAction`, `publishAction`, `duplicateAction`, `moveActions`, `deleteAction` | `record-actions.tsx` |
| The open record | `RecordFrame`, `EmptyRecord` | `src/components/crm/record-frame.tsx` |
| The dot after its name, and what needs a look | `status` on `RecordFrame`, `RecordNotice` | `shared/record-status.tsx` |
| Its first card | `RecordDetails` | `shared/record-details.tsx` |
| Related lines, one tab each in the Details block | `tabs` on `RecordDetails`; `RecordTabs` for a second block with tabs | `shared/record-tabs.tsx` |
| Its other cards | `PanelCard` | `shared/panel-card.tsx` |
| Its lines | `PropertyRows` and its rows, `PropertyTextRow` | `shared/property-rows.tsx`, `property-text-row.tsx` |
| Saving, and the line that says so | `useFormAutoSave`, `PropertySaveRow` | `src/lib/hooks/use-auto-save.ts`, `shared/property-rows.tsx` |
| Its buttons and the right ⋮ | `RecordFooter` | `shared/record-footer.tsx` |
| Requests that wait for a yes or no | `useRequests`, `RequestsList`, `RequestRecord` | `requests-list.tsx` |
| Reject with a note, Approve | `useKeptNotes`, `NoteBackCard`, `answerActions` | `request-answer.tsx` |
| Somebody who wrote through the site | `VisitorRecord`, `emailAction` | `visitor-record.tsx`, `email-them.tsx` |
| Overview | `DashboardOverview`, `NumberCard`, `NeedsYouCard`, `OverviewList` | `overview.tsx`, `number-card.tsx` |
| A question, a form or a view in a dropdown | `QuestionDropdown`, `FormDropdown`, `DropdownView` | `shared/clicked-dropdown.tsx`, `dropdown-view.tsx` |

**An app gets these with a shell merge.** Never copy one in by hand, which forks it. If
the app hasn't had the merge, say so and stop. A shell file (`src/components/shared/`,
`ui/`, `shell/`, `crm/`, `settings/`) is never edited from an app.

## How to run it

1. **Pick the target.** Tyler names the dashboard. It is already in three panels.
   Never turn a table or a list page into three panels unless he asks for exactly
   that (Tyler, 6 Nov 2026, after Travel's Trips table was made into three panels:
   "I never said to do that. I said to fix the 3 panel dashboard"). When the name could mean two
   screens, ask which one first. In Travel, "the trips dashboard" is the trip page,
   `/trips/<id>`. Read its route, its component, its three panels, its menus and its
   docs in the app's `workspace/docs/`.
2. **Map it.** Write a short table: each thing the dashboard has today, and the piece
   above that takes it. Anything that fits no piece is listed as a question, never
   dropped.
   - **Fix what's there; anything new is a "/" block** (Tyler, 6 Nov 2026: "fix
     whats already there and anything new to add should just be blocks"). Never
     offer invented cards or panels.
   - **Find every mismatch yourself**, in every menu, list and record ("Dont make me
     list them all. find them yoyurself").
   - **Everything a mode or menu does today still works after.** Saved widths, tabs, pages,
     covers and old links survive.
3. **Ask.** One round of at most four questions through the option tool, each naming
   the dashboard, with a recommended first option. Typical ones: which lists go on the
   left and in what order, what waits in Needs you, which buttons a record starts
   with, and which widgets Overview starts with.
4. **Write one task file** in the app's `workspace/tasks/`, with Tyler's words, his
   answers and the map. One request is one file.
5. **Build** in this order: the address, the frame, the lists, the record, New,
   Overview.
6. **Write the docs in the same turn**, in the app's `workspace/docs/`. A dashboard's
   doc says only what is its own and points at the shared one. Remove every line about
   what was taken away.
7. **Prove it** with `.agents/skills/validate-app/SKILL.md` and the list at the end of
   this file.

## The left panel

- **The frame draws it.** Hand it `title`, `rows`, `add`, `settings`, `appBlocks` and
  `offer`. The header is the hide button, the name, the + and the ⋮. When they don't
  fit, the + becomes the first row of the ⋮.
- **A list is a row on the left** (Tyler, 8 Nov 2026: "we're moving the 3 tabs ... to
  the left side as a block"), its types too.
- **The ⋮ never holds a link that leaves it** (Tyler, 31 Dec 2026: "Never put direct
  redirect links in this 3 dot dropdown"). Every setting the dashboard is about is a row in its
  Settings tab (`settings`), and the app's Settings page has none of them. A few choices drop from the row (`MenuChoiceRow`), and only a
  setting with a lot in it opens in the same box. Three or more that belong
  together, such as its plans, are a toggle there (`settingsToggles`).
- **Each row in the ⋮ has an icon** and no arrow. One or two odd rows get no toggle over
  them (Tyler, 31 Dec 2026: "1 or 2 off fields should not be in a toggle").
- **A form in the ⋮ has the same toggles** (Tyler, 31 Dec 2026: "These should be toggles
  with same ui"). Each part is a `MenuBand` with `form`, its one "i" beside the toggle's
  name. `openWhen` opens a folded one that holds the box stopping the save. Duplicate and
  Delete are icons in the footer. Directory's `featured-plans.tsx` is the one to copy.
- **No block repeats a list:** no Needs you or Categories block, and no block of types (Tyler, 31 Dec
  2026: "We need to remove all the needs you block. That should be moved into a tab in
  the middle panel").
- **The Dashboards block is fixed, but moves** ("It can be a fixed block but I'd need to
  be able to move it too"). It is never in the "/" list, the editor can't delete it, and
  the server puts it back at the top of a page saved without it (`withFixedBlock` in
  `src/lib/notes/fixed-block.ts`).
- **A site's saved order is kept.** Never rename a row's key, a block's `node` or its
  `kind`.
- **A bare address** opens the list and record last open. A browser that was never
  there gets the first list, not Overview.
- **Every left panel has a cover photo** (Tyler, 7 Nov 2026: "both panel is missing
  cover photo") and Lock blocks. The frame brings both. In an app with several
  dashboards, `coverEverywhere` puts "Use on every dashboard" under the pictures.
- **A new "/" block** is a `BlockCard` with `SideRows` in it
  (`shared/notes/block-card.tsx`, `side-rows.tsx`): one line a row, no lines between
  rows, the figure in a grey pill, five rows and then "Show all 12". An app adds its
  own from its `src/app/options.ts` (`docs/shell/admin-blocks-and-widgets.md`).

## The middle

- **One header only** (Tyler, 7 Nov 2026: "There should only be one middle header"), in
  this order: tabs or the list's name, "N selected", the search, Select, Filter, New.
  `RecordsList` draws it.
- **Slices of one list are tabs or Filter rows,** never rows on the left. A list whose records
  have a status starts on the live ones.
- **Needs you is the second tab** and holds everything that waits for the admin, of
  every kind, the longest wait first. Its number counts only what waits for the admin.
  Select there never approves or rejects.
- **Every table has a `name`,** which gives it the ⋮ that hides, shows and moves columns
  (Tyler, 31 Dec 2026: "Every table should have a 3 dot dropdown here to hide/unhide and
  rearrange cols"). The name is saved for the whole site, so never change it. Each row draws
  exactly one cell for each column, in the same order.
- **Columns drop out as the middle narrows,** each only once there is room for every one
  before it. The rule is `hidden md:hidden @4xl:table-cell`: without `md:hidden` the
  table's own rule shows it on any laptop.
- **A value that can change is changed in the table,** through the cells above. One that can't
  says why (`why`). A count opens the list it counts, when that list shows exactly that many.
- **A row, its right-click menu and the footer take the same actions,** written once in
  one `actionsOf(record)`.
- **Select** offers only what makes sense for many. Anything that must be read first,
  such as Approve, stays one at a time.
- **None is grey. Missing is orange,** only for what a live record should have. A thing
  that has waited three days is orange.

## The open record

- **The panel is never empty by hand.** It has no ×. It opens the record last open, or
  the first row. Only a list with nothing in it leaves `EmptyRecord`.
- **Details is the first card** (Tyler, 30 Dec 2026: "every panels must have a "Details"
  toggle"). Every field is a line, changed right there, shown once. Name is first,
  Status is near the top, Changes is last, and photos go under it.
- **Related blocks are one big block with tabs, never a stack** (Tyler, 1 Jan 2027:
  "Combine relevant blocks into one big block with horizontal tabs", with an arrow under
  the Details heading of an account).
  - **The tabs are one row right under the Details heading,** underlined. The first is
    General, with Name, Status and the lines that belong to no other tab. The heading
    still folds the whole block.
  - **Three or more related lines are a tab,** named for what they are: Visit, Contact,
    Page. One or two stay in General. A record with nothing to combine has no tabs.
  - **Blocks that hold facts go in Details** (his answer: "Related ones"). One where
    somebody does something, such as a mailbox, a phone number or comments, stays a
    `PanelCard` of its own below.
  - **Two or more blocks below about the same thing** are one block with tabs as well,
    such as an idea's Script and Title.
  - **Three tabs at most,** with short names (Tyler, 1 Jan 2027: "max 3 tabs, the extras
    should find a new location"). A fourth fails the type check. What is left over joins
    the tab it belongs with, under a small heading, or is a block of its own below.
  - **20px between tabs,** as a list's tabs have (the same day, of 12px: "Tabs too close
    together"). The piece sets it.
  - **The tabs follow Settings → Styling → Dashboard tabs,** pills or underline (Tyler,
    1 Jan 2027, of an underlined row on a site with pills: "not using the standard Ui
    thats already in settings"). The piece reads the setting. Never pass a style, and
    never draw a row of tabs in a block any other way.
  - **In a narrower panel, tabs that don't fit** go into a ⋮ after them. None is cut in
    half.
  - **A line that stops the save opens its tab,** so the words in Changes still lead to it.
  - **Never draw these tabs by hand.** An app without `shared/record-tabs.tsx` gets it with
    its next shell merge. Until then its `RecordGroup` cards stay, and the task says so.
- **The dot after the name is its status** (`status` on `RecordFrame`), orange when
  something needs a look. A click on it says why. Say it with `RecordNotice` anywhere in
  the record's body. No strip of words goes over Details.
- **The blocks below Details come in one order:** what the record holds or is linked to,
  then the site's own fields, then Views.
- **It saves while you type.** There is no Save button. A line that can't be saved
  turns red, Changes says why, and a click on those words opens it.
- **The footer** has the page, the record's main button and the ⋮ last. `RecordFooter`
  puts an eye beside each action, kept for the whole site under its `kind` and the
  action's `tick`. Set `defaults` to two or three buttons.
- **Save, Approve, Reject and Send are `fixed`,** so nobody can hide them.
- **Say what an action does before it happens** when it emails somebody, ends something
  paid for or can't be undone. A question names the record.
- **Nothing pops up when something works.** Errors do, through `showErrorToast`.
- **The words are the same on every record:** Name, Status, Type, Description for the long
  text, Summary for the short one, Page address, Fields. A copy is "Joe's (copy)". Change the label,
  never the stored name.

## Overview

- **Two panels:** the left one, then the widgets straight on the page (Tyler, 8 Nov
  2026: "Remove the right panel for overview dashboard"). The frame does this when
  `overview` is showing.
- **Up to two rows:** numbers on top, lists under them ("I want top row to have 2 col
  and bottom row to have 3 col (2 row max)"). The left ⋮'s Widgets tab sets it, saved
  for the whole site.
- **Needs you is the first number.** Use `NeedsYouCard`.
- **A number opens the list it counts,** already filtered. A number with no list behind
  it isn't a button.
- **A widget's id is saved in every site's layout.** Change its title, never its id. A
  changed starting layout must leave arranged sites as they are.

## New

- **Ask only what a record can't exist without.** Everything else is filled in on the
  right, where the record opens as soon as it is made.
- **`NewRecord` keeps what was typed** after a click outside. A second way to add,
  such as a CSV file, is the first choice in the same dropdown, not a second button.

## What stays a window

A dashboard opens no windows. The exceptions are ones Tyler asked to keep, such as
Directory's big window for writing a post and Trade's window with a trade list beside its
chart. Ask before adding one. A big one is the shell's `BigWindow`
(`shared/big-window.tsx`), never a frame of its own.

## An app that keeps a frame of its own

Project and Trade have panels the shared frame can't draw yet. They use the
pieces inside their own frame, and these rules still hold:

- **`SideTogglesProvider`** (`shared/three-panels.tsx`) around the frame, so the shell's
  hide and reopen buttons work in it. A hidden side comes back from the middle's header
  (Tyler, 8 Nov 2026: "Put the uncollapse icon here ... and remove this knob").
- **The right panel carries the left one's cover on, always** (Tyler, 12 Nov 2026:
  "Update the 3 panel skill to always connect right panel to the left panel bg"). Wrap
  the panels in `RightCoverProvider`. A right panel that isn't a `RecordFrame` is
  `relative isolate` and draws `RightPanelCover` first, and its header's bottom line
  goes see-through while there is a cover.
- **Every side panel's scrolling body carries `data-side-panel-body`,** or Settings →
  Styling → Panel cards → Opacity can't reach its first card (Tyler, 12 Nov 2026: "the
  block header has to connect to the opacity settings").
- **15px gutters** (`PANEL_GUTTER` in `src/lib/layout/panel-gutter.ts`), 57px headers
  (`DashboardCardHeader`), 24px at the middle's sides (`middleGutterClassName`).
- **Dividing lines have no colour class,** so they follow Settings → Styling → Divider
  lines, and a line is drawn once.
- **Side panels open at their narrowest.** A changed default needs a new number on the
  layout key, or old browsers keep the old width.
- **A locked page reads at full strength,** never faded (Tyler, 7 Nov 2026: "Why is
  there a shade overlay when the left panel is locked?"). Pass `locked`, not `disabled`.
- **A menu that hasn't moved** keeps `TabbedMenu` without `flat` and `PickGroup` rows
  until its screen does. Project's have all moved: an open task has no ⋮ in its header,
  its fields are the Details card and the rest is in the footer. Follow is Project's own,
  not part of this design ("its only specific to project app").
- **Comments and files on a Project task are "/" blocks** (Tyler, 6 Nov 2026: "Make
  comments a block"), and there is no Add row under the body. They are in
  `apps/project/src/components/project/notes/`.

## The "/" list

`shared/notes/note-blocks-menu.tsx` in the shell.

- **Two groups:** Basic blocks, then Advanced blocks under one line.
- **Basic blocks are the same in every app,** in this order: Image, Video, Checklist,
  Callout, Divider, Fold section, Web page, Links.
- **Advanced blocks** are the app's own live ones.
- **Each row is the icon and the name alone** (Tyler, 6 Nov 2026: "remove the sub
  label").
- **Right-click** on the page opens the same list at the pointer. On a block, or with
  words selected, the browser's own menu stays.

## Words on screen

- No em dashes. Sentence case. Plain words: "None", "Show all 12".
- "Dashboard" and "left menu", never "screen" or "sidebar".
- Tooltips are shadcn's, never `title=`, and never only repeat a button's name.
- A tip on a field is `hint` or `tip`, which draws the "i".

## Keep it that way

Copy the test `apps/directory/src/components/directory/dashboards-share-their-ui.test.ts`
into an app once its dashboards use the pieces. It fails, and names the file, when a
dashboard draws its own frame, table, ⋮, footer or window.

## Before calling it done

Use Playwright through `validate-app/browser.mjs`, one script per check, and print
numbers. Block writes unless the check is about a save, and undo a save after.

- **Widths:** at 1280, 1440 and 1920 no table is wider than its panel, and no header button
  covers another. At 1024 the list and the record stand side by side. At 390 one panel
  shows at a time, and every header button can be clicked with a row ticked.
- **The left rows:** click each. The address changes, the left panel is the same
  element before and after, the first row opens on the right, and each count matches
  its list.
- **The Dashboards block:** try to delete it with select all and Backspace. It stays.
- **The table:** hide a column, move one, reload, put both back. The console has no
  "draws … cells" error.
- **The keyboard:** Tab stops once in the list, up and down move, Enter opens, Escape
  closes a dropdown and lands where it was opened from.
- **The record:** each line opens, saves and says "Saved". A wrong value turns red and
  says why, and opens its tab. The ⋮'s eyes change the footer and stay after a reload.
- **The tabs in Details:** each shows its lines at the panel's narrowest, and no two
  blocks that hold facts about the same thing are stacked.
- **Delete** opens the next row, and the deleted one is gone without a reload.
- **An old link and an old saved page** still open: the ones from before the change.
- **Overview:** each number's list shows the same number.
- **The cover** shows behind the right panel's header too, and Panel cards → Opacity
  reaches the first card of both side panels.
- **Light and dark,** with the console open.
