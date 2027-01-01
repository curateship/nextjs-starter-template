# Dropdowns that replaced windows

Tyler, 30 Dec 2026: "I want all modals to be dropdowns." Admin's Users dashboard
and the left panel's ⋮ went first, and every other dashboard followed the same
day ("sweep the app and make the same changes to all the dashboards").

**Still windows, because they aren't dashboards:** the Settings pages, the account
pages, the front page editor, the media picker, the workspace switcher and the
member's own feedback window. The switcher's New workspace form is a dropdown,
because it is the Workspaces dashboard's form.

## How one behaves

- **One box.** Something opened from a row in a dropdown takes the place of the
  list in the same box, under a back arrow. A second box never opens beside it.
  The one exception is a simple field in a left panel's ⋮, such as a few choices or a
  name: it drops a small box or list under its row, at the right edge, and the ⋮ stays
  (Tyler, 1 Jan 2027: "Simple fields in the 3 dot dropdown does not need open its own
  panel", then "should appear on the right side").
- **One width**, 20.4rem, so a path through several views never changes size.
  The left panel's ⋮ is 18.4rem and the one in a record's footer 13.6rem, and
  what opens inside them keeps their width. A form that needs more says so: a
  segment's rules and an import are 30rem.
  The box is never taller than the room it has. Its middle scrolls, and its
  header and buttons stay in view.
- **One spacing**, the same in every dropdown: list rows 28px tall with 14px words
  and 4px round them, and 12px round a box of fields
  (`src/lib/layout/dropdown-look.ts`).
- **One line:** its edge, the cards in it and its buttons are all Styling →
  Modal and popover → Border. The boxes you type or pick in keep the line every field has.
- **The header** is light grey. The back button is as wide as its words, so
  pointing at it doesn't shade the whole line (Tyler, 30 Dec 2026: "the button
  shouldnt highlight the whole row").
- **Escape and the back arrow** go back one view, and the keyboard lands on the
  row it came from. With no view behind it, they close the dropdown.
- **A click outside closes it**, and so does a second click on the button that
  opened it, unless something typed would be lost or something is being sent.
- **Typed work is asked about.** Back and Escape show "Discard changes?" in the
  same box, and Keep editing returns to the field the keyboard was in. The
  form's own Cancel throws the edits away without asking.
- **A question is never answered by accident.** The second click of a
  double-click and an Enter still held down do nothing.
- **When the work is done** the dropdown closes first and the list is read again
  after, because the row it hangs from may be gone. If it fails, it stays open
  and a red message says why.
- **Folds are remembered.** A heading left folded is folded in the first frame
  the next time, so its arrow doesn't turn again on every switch of tab.
- **An arrow** on a heading here, and on a line in the right panel's Details,
  shows only while the mouse is on that row or the keyboard is (Tyler, 30 Dec
  2026: "show arrow on hover over only"). A touch screen always shows it. The
  classes are `HOVER_ARROW` in `lib/layout/hover-arrow.ts`. A plain row in a ⋮ has none
  (Tyler, 31 Dec 2026: "remove arrow").

- **It hangs from what was clicked.** A question asked from a menu's row hangs
  from the button that menu dropped from, and one from a right-click hangs from
  that point (`lib/last-click.ts`). A form an address opens by itself hangs from
  the upper middle of the screen.
- **What is wrong is said in the app's own red message**, never in the browser's
  bubble.
- **A window opened from a dropdown keeps the keyboard.** The dropdown stays open
  behind it with what was typed. Before any key or click, a dropdown takes the
  keyboard back from the menu row that opened it, and it never takes it back
  from a window. Until 31 Dec 2026 it did, and the window took it again, without
  end. A test of Travel's Rename tag, which asks "Join tags?" in a window, found
  it. It needs a form sent with no key or click since the dropdown opened, so
  nobody is known to have met it on screen. `dropdown-view.test.tsx` holds the
  case.

## A record's panel

- **The fold icon** in the header, before the button that hides the panel, folds
  every section of the record, and opens them all once none is open (Tyler, 30 Dec
  2026: "replace it with this collapse and uncollapse all toggles"). This browser
  remembers what is open. In a panel too narrow for a record that has header
  buttons of its own, as Directory's listings do, the fold icon goes first and
  then the picture, so the button that hides the panel is never cut off.
- **Every section is a panel card** (`PanelCard`): an icon and a name on a band
  that folds. Plain headings with no card were tried on 30 Dec 2026, and Tyler had
  the cards put back the same day ("lets go back to the old right panel header
  ui"). Admin → Styling → Panel cards sets their look.
- **A folded section is white and an open one's heading is grey** (Tyler, 30 Dec 2026:
  "when collapsed, the bg is white. when uncollapsed, it goes gray").
- **Details is the first section of every record** (Tyler, 30 Dec 2026: "every
  panels must have a "Details" toggle"). Every field is a line, changed right
  there. A line that can't be changed says why behind its "i". A long list, such as
  who an email went to, is a section that starts folded and is read when it opens.
  Three or more lines about one thing are a section of their own (`RecordGroup`), and
  photos are the last line of Details.
- **A dot after the record's name** has the colour of its status, and is orange when
  something needs a look. A click on it shows the status and why, with any button for it
  (Tyler, 31 Dec 2026: "Remove all alerts here and instead add a color dot status").
  `RecordFrame` draws it from `status`, and each `RecordNotice` in the record is
  collected into it (`shared/record-status.tsx`).
- **An announcement's What you want to say** opens by itself for a new one, or when
  its title or message is missing.
- **The footer** holds the record's actions with the ⋮ last. Each line of the ⋮
  has an eye that shows or hides its button, for every admin of the site. The
  row never becomes two: it shows icons with whole names, then whole names, then
  icons with short names, then short names, then icons alone. When even the icons
  don't fit, the last shown ones leave the row and stay in the ⋮.
- **Save, Approve, Reject and Send have no eye**, because hiding them would
  leave the panel with no way to finish.
- **Every footer is light grey**, in the right panel and in a dropdown (Tyler, 30
  Dec 2026: "make sure all the footer bg is light gray too").
- **Under a reply box it is the same footer.** The Inbox has Send later and Send,
  and Feedback has Send, then the ⋮, with nothing ticked at first. What helps
  write the reply, such as Draft with AI and Attach, is inside the box.

## Which piece to use

| Need | Piece |
| --- | --- |
| A question or form hung from any button, row or point | `useDropdownAt` and `DropdownAt` |
| A question or form on a screen that only knows it is open | `QuestionDropdown` and `FormDropdown` |
| A record's footer and its ⋮ | `RecordFooter`, with one `RecordAction` for each thing |
| What an action asks | `ActionQuestion`, or a `DropdownView` of its own, as the action's `view` |
| The same view opened from a list's row | `ViewDropdown` |
| One view in a dropdown | `DropdownView` |
| An "are you sure?" | `QuestionView` |
| A ⋮ with tabs in this look | `TabbedMenu` with `flat`, and `MenuBand`, `MenuRow`, `MenuChoiceRow`, `MenuViewRow`, `MenuViewIconButton` and `MenuViewFooterButton` |
| A long form in parts, each in its own panel | `MenuPanelRow`, as in `plan-view.tsx` |
| Lines in a right panel | `PropertyRows` and the rows in `property-rows.tsx`, inside a `PanelCard` with `main` |
| A typed value as one of those lines | `PropertyTextRow` |
| A New button that asks its questions | `NewRecord`, with `NewText`, `NewChoice` and `NewQuestion` |
| A line that says "Saved" or what stops it | `PropertySaveRow`, the last in Details |
| A list picked from rows, in Select's menu | `BulkPickRows` |
| A tip behind an "i", which a click shows and pointing at it does not | `InfoTip`, or `hint` on `FieldLabel` |

The other pieces of a dashboard are in the repo's `docs/shell/three-panel-pieces.md`.

`TabbedMenu` without `flat` keeps the older boxed look, for an app screen that
has not moved yet.

The files are `dropdown-view.tsx`, `clicked-dropdown.tsx`, `use-dropdown-at.ts`,
`property-rows.tsx`, `property-text-row.tsx`, `record-footer.tsx` and
`action-question.tsx` in `src/components/shared/`, and `menu-views.tsx` and `tabbed-menu.tsx` in
`src/components/shared/notes/`. `MenuViewsContext` has its own file on purpose:
kept beside the rows, an edit to that file left the rows dead in any page that
was already open.
