# The folding menu

Every ⋮ and "+ Add" dropdown in every app is one component:
`src/components/shared/folding-menu.tsx`. It started on Travel's trip page,
drawn like Project's task menu, and moved into the shell on 3 Nov 2026 so all
apps look the same. Tyler: "we still need to have all apps to be standardize".

## What it is made of

- **`FoldingMenu`:** the dropdown itself. It is 294px wide when it has folding
  rows. With `fit` it is as wide as its longest row, at least 160px, for a
  menu of actions alone. `align="end"` opens it leftward from a ⋮ at the right
  of the screen, `align="start"` rightward. A tall menu scrolls inside the
  screen.
- **`MenuSection`:** one folding row: its name on the left, what it holds now
  in grey on the right, and an arrow that turns as it opens. The fields under
  it sit 16px from the menu's edge and save themselves. There is no Save
  button.
- **`useOpenSections`:** which folding rows are open. Each opens on its own.
- **`MenuLine`:** the one line, edge to edge, between the folding rows and the
  actions.
- **`MenuAction`:** an action under the line, such as Duplicate. `destructive`
  draws it red, for Delete, which always comes last.
- **Rows:** 32px tall at 13px, with no gap and no line between them, and 8px
  around them.
- **Boxes opened from inside it** (selects, date pickers, the media library)
  don't close the menu.

## The other ⋮ menus match it

Two kinds of ⋮ are not a `FoldingMenu`. Both are drawn to the same sizes since
30 Dec 2026, when Tyler said of Directory's menus and the shell's: "the
spacing and font is all different size", and picked "The shell copies
Directory".

- **A ⋮ made of a `DropdownMenu`** wears `dotsMenuLook`
  (`src/lib/layout/dots-menu-look.ts`) on its content: 8px around the rows,
  rows 32px tall with 13px words, and lines edge to edge. The ⋮ in the top row
  of links, a block's ⋮, a block row's ⋮ and a sequence email's ⋮ wear it. So
  does the list that drops from a row in a settings ⋮ (`PickMenuRow`).
- **A settings ⋮** (`TabbedMenu`, a record's ⋮ and a left page's ⋮) has 12px on
  every side of what a tab holds, and 12px between its parts. A tab's content
  is one `grid gap-3 p-3`, and the menu adds no space of its own.
  - The red row comes last, under `MenuRedLine`. Both are children of that
    grid, so the row has 12px on all four sides. Never put a margin on either.
  - Words are 13px: headings, grouped rows, action rows and footers. The same
    grouped rows on a page, outside a ⋮, stay 14px.

## Where it is used

- **Travel:** the trip's ⋮, an activity's ⋮, the schedule's "+ Add" and the ⋮
  after its tabs.
- **Video:** the ⋮ in the editor's Thumbnail panel, holding How many to make,
  Picture model, Check it, Templates and Copy a style.
- **Every other app** has the file, and draws a new ⋮ menu with it.

The UI standard's "The one dropdown look" says how it is laid out
(`.agents/skills/Ui-standards/SKILL.md`).

## The arrow on a link with pages under it

A link with pages under it, such as Admin Dashboard over CRM and Automations,
has a fold arrow at its right end that shows only while the row is pointed at
or the arrow has keyboard focus. The arrow floats over the row's end
(`sidebar-group-collapsible.tsx`), so while it is hidden the name has the
whole row, and only while it shows does the name give it 32px. Before 9 Nov
2026 the hidden arrow still held its 32px, so "Admin Dashboard" was cut to
"Admin…" with empty room beside it (Tyler: "theres still too much space here
for the text to truncate").

The pages under a link (Events' Submissions, Admin's CRM) sit indented behind
their line on the left but keep no gap on the right, so a name runs to the
same edge as the links above it before it is cut short. Until 18 Nov 2026 the
list kept 24px empty on its right, so "Submissions" was cut to "Submis…"
beside empty room (Tyler: "this sub-link has more room should it shouldnt
truncate so early").
