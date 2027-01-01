# Side panels and Settings → Styling

Project's four three-panel dashboards follow Admin → Styling's panel settings
the same way the shell's dashboards (Admin, the CRM, Automations) do. Those
four are the site admin's My dashboard, an employee's My dashboard, a
project's page and the Team dashboard. Tyler asked for it on 11 Nov 2026: "my
dashboard and project dashboardd left and right panel is not fully wired in
the styling settings".

The settings themselves are described once, for every app, in the shell's
`workspace/docs/settings/block-styling.md` and `side-panel-widths.md`. This
file says how Project's own panels pick them up.

- **Side panels widths:** the left and right panels open at Left panel width
  and Right panel width, 10% and 12% unless changed. Neither drags narrower
  than that. Project's own frame (`src/components/project/three-panels.tsx`)
  reads them as the shell's `ThreePanels` does. Before this it opened both
  sides at a fixed 16%.
- **One width for every dashboard:** all four keep their dragged widths under
  one key, `PANEL_LAYOUT_KEY` in `src/lib/project/panel-keys.ts`, with the two
  widths added (`project-panels-horizontal-4:10-12`). So a panel dragged on one
  is the same on the rest, and a panel folded on one is folded on the rest,
  because a folded panel is a width of nothing under the same key. Widths
  people had set on each dashboard went back to the narrowest once.
- **Reset panels:** a changed setting reaches every browser, and Reset panels
  forgets Project's widths along with the shell's.
- **On a tablet,** from 1000 to 1280px wide, the list and the open record stand
  side by side, with the record 20rem wide. The left panel is behind its own
  pill. Under 1000px one panel shows at a time.
- **Panel spacing:** the side panels use the shell's `PANEL_GUTTER`
  (`src/lib/layout/panel-gutter.ts`); Project's own copy is gone. That means
  15px at a panel's sides and bottom, the first card
  straight under the header, and no space between one card and the next.
- **Advanced blocks reach the panel's edges:** each panel body carries
  `--panel-gutter`, and Project's own live blocks sit in
  `ADVANCED_BLOCK_FRAME` (`notes/note-block-drawings.tsx`), which reads it.
  Those blocks are every advanced one in the "/" list: Task card, File,
  Comments, Video or Promo, Projects, Daily card, Rating calendar and trend,
  Inbox, the five team blocks and Milestones (`ADVANCED_ATOM_TYPES`
  in `src/lib/project/note-blocks.ts`). In an open task's notes, which sit
  4px further in, they reach 4px further, so they meet the right panel's
  edges too (Tyler, 12 Nov 2026: "edge padding is not applied"). Notes that
  open with a block put it straight under the task's header, with none of
  the notes' 4px or the block's own 8px above it ("right panel still has
  the gap", `task-notes.tsx`). A locked page, drawn read
  only, reaches the edges the same way (`ADVANCED_READER_FRAME` in
  `notes/note-reader.tsx`); until 11 Nov 2026 its blocks sat 15px in while
  locked (Tyler: "it changes depending on lock or unlock thats why"). Image, Callout, Checklist and the other basic
  blocks keep the 15px.
- **Panel cards → Opacity:** each side panel's body is marked
  `data-side-panel-body`. So the first block on the site admin's page, on a
  project's page and on a team's page lets the cover show through it at the
  Opacity set.
- **Panel cards on the right:** an open task's notices are drawn as shell
  panel cards (`PanelNotice`, `src/components/project/panel-notice.tsx`).
  Every Panel cards setting reaches them: corners, grey, tile, border,
  shadow, reaching the panel's edges, and Opacity when one is first. The
  notices are "… handed you this task", "Waiting for review", "Asked for
  …", Move to project, Ask for more time and Remind me. Move to project
  stacks its picker over its buttons, because the right panel is narrow at
  any screen size.
- **Opacity on a page read, not written:** a locked page, or one the reader
  can't change, is not drawn in an editor, so the shell's rule misses it.
  `PAGE_BLOCK_STYLES` in `project-page-notes.tsx` gives its first block the
  same rule. An employee's Daily card has no card box, only its words on the
  sky, so Opacity has nothing to change there.

## The rest of the shell's three-panel behaviour

Tyler, 11 Nov 2026: "I dont want to have to list everything. Check shell and
fill in missing features." These match the shell's dashboards now.

- **Folding slides:** a side panel folds and opens over 240ms rather than
  snapping (`usePanelFold` in Project's frame).
- **Blocks sit flush:** two blocks in a row on a page sit one straight under
  the other ([Notes and the "/" blocks](notes-and-blocks.md)).
- **The ⋮ menus are the shell's** `TabbedMenu` in its flat look, 18.4rem wide,
  with Lock blocks at the foot of Settings ([The left ⋮ menus](settings-menus.md)).
- **The Inbox card's tabs** follow Settings → Styling → Dashboard tabs
  (`DashboardTabs`).
- **On a phone,** a task opened by itself on arrival is forgotten once
  another is opened (`use-remembered-task.ts`). So pressing it again later
  shows it instead of staying on the list.

Still different from the shell:

- **Coming back to where you were:** the shell restores a dashboard's whole
  address (filters, sort, the open record), per person and per site.
  Project restores the filters of each dashboard (`use-kept-filters.ts`) and
  the open task, and not the sort or the search words. Matching it means a shell change or
  renaming `?task=` across Project, notice links included.

Since 1 Jan 2027 a locked page works as the shell's: its blocks keep their ⋮ and
still move, and Delete block asks, then unlocks the page and deletes. The
server lets a move through and refuses every other change (`onlyMovesBlocks` in
`src/lib/project/notes.ts`).
