# The left ⋮ menus, and dropdowns in place of windows

Two rules the whole app follows since 1 Jan 2027 (task
`workspace/tasks/Shell look/project-dashboards-match-the-three-panel-design.md`).

## Each left panel's ⋮ holds its settings

Both My dashboards, a project's page and the Team dashboard have a ⋮ at the
top of the left panel, in the shell's flat look: a Settings tab with its rows
first, then toggles that open, and Lock blocks at its foot. A project and a
team have a Members tab beside it, with Invite at its foot, so a long list
never pushes it out of view. Both My dashboards have a **Notifications** tab
beside it (Tyler, 1 Jan 2027: "Notification should have its own tab").

- **A setting for one block is in that block's own ⋮**, never in the panel's.
  The Daily habits block's has Routine habits and Card layout (see
  [The Daily card](daily-card.md#in-the-blocks--for-the-site-admin)).
- **A row with one field or a few choices** drops a small box under itself.
- **Something big**, such as a cover or the Bin, opens as a view in the same
  menu, with a back arrow.
- **The site admin can put a Cover photo on every dashboard at once.** That
  asks first, naming how many projects and teams it changes. Archived projects
  change too. An employee's own page never does.
- **The Projects and Teams tables** open the same rows in a dropdown over the
  table, from Settings in a row's right-click.

## The small ⋮ on a message, an announcement and a habit

Each is the shell's `FoldingMenu`, as wide as its longest row, with an icon on
every row and the row that removes something in red, last. They are the same
menu every app draws, so a change to the shell's reaches them. A Board card's
⋮ opens the task's own menu, the one a right-click opens.

## A typed field

It saves once the typing stops, one save at a time, and when it is left. See
[Fields that save themselves](fields-that-save-themselves.md).

## Nothing opens as a window

Every form and question hangs from what was clicked. Only "are you sure?"
questions are still windows, because a delete should stop everything else.

- **Cancel throws away what was typed at once.** Clicking beside the dropdown
  with something typed asks first.
- **A box that can't be sent turns red** with the reason under it. Messages
  from the server stay in the corner.
- **Every form is 20.4rem wide**, the shell's width. Check-in, Catch up, New
  meeting and the header's task search are 30rem, because they hold lists or
  pairs of fields.

## Where it lives

- **The rows:** `src/components/project/settings-rows.tsx`.
- **Each menu:** `my-settings.tsx`, `project-settings.tsx` and
  `team-settings.tsx`, beside it.
- **The dropdowns:** the shell's `clicked-dropdown.tsx` and
  `dropdown-view.tsx` in `src/components/shared/`.
- **The test that keeps it so:** `dashboards-share-their-ui.test.ts` names any
  file that draws its own table, ⋮ or window.
