# Forms, tables, dialogs, and accessibility

Custom Shell uses shared controls for:

- Buttons, fields, selects, and tabs.
- Cards and tables.
- Dialogs and menus.
- Loading and empty states.

A feature composes those controls instead of making a slightly different local
version.

Search fields use `DashboardToolbarSearch`, including searches inside dialogs
and the signed-out site header. The shared field owns the icon and clear button.
A submitted search keeps its real field name, so clearing stays local and
submitting still sends the current query.

Selects fill their row on a narrow screen and fit their content from the small
breakpoint upwards. A feature does not pin a select to its own width.

`FieldLabel` keeps help text behind an "i" beside the visible label. A click
shows it, and pointing at it does not (since 30 Dec 2026). The same
text also sits inside the linked label as visually hidden text, so a screen
reader reads the hint when the field receives focus. The info button remains a
pointer and touch control with `tabIndex={-1}`. It does not interrupt the form's
keyboard order or submit the form.

Forms keep one visible home for each error:

- A field error sits with the field.
- A request error sits in the form or dialog that made the request.
- Nothing pops up when something works (Tyler, 10 Nov 2026: "Remove all
  success toast"): the changed screen is the answer. Toasts are for failures
  and for work only partly done, which says the part that was not done.

Required fields open without an invalid state. Leaving a required field empty
or attempting the action marks it with `aria-invalid`; entering a value clears
the mark without discarding anything. Action buttons do not carry
`aria-invalid`. If an action needs a choice first, the enabled button explains
the missing choice through the shared error toast.

## Tables and lists

Admin lists use:

- The shared dashboard table frame and row actions.
- Shared selection, pagination, and empty states.
- An error row inside the table when loading fails. The error names the failed
  list and offers Try again, and the empty message stays hidden until a load
  succeeds.
- Sortable headings that expose `aria-sort`.
- Route search values for filters, current page, sort, and an open record when
  losing them on reload would interrupt the task.
- A level-two heading for the table title. A nested table can ask for a lower
  heading level when its surrounding section already has a title.

At phone width, a list keeps its identifying column and any action that cannot
be reached another way. Lower-priority details return at 768px. A heading and
its cells always hide together, and the main cell may show one compact detail
under its title when that avoids keeping a whole column.

Bulk actions name how many records they affect and ask before a destructive
change. The action works from stable ids, not from row positions that could
change after a sort or refresh.

Changing the search, sort, page, or rows-per-page clears selected rows. A bulk
action never keeps acting on rows that have left the screen.

`EmptyRow` owns the spacing and type for an empty card or panel. `ErrorRow` owns
a failed data surface and its retry. `InlineError` owns a saved failure detail
that must remain beside its record. Lists that extend in place use the shared
ghost `LoadMoreButton`; its label keeps its width while the spinner runs.

## Dialogs and panels

Dialogs follow the same interaction rules:

- Trap focus and provide an accessible title.
- Return focus to the opener.
- Stay open while an irreversible request runs.
- Apply the same close rule to Escape, the backdrop, the close button, and
  cancel actions.
- Ask before discarding unsaved form work.

Resizable panels keep their collapsed state distinct from an unmounted view.
Work such as automatic refresh must stop when a panel cannot be seen, even if
the component remains mounted.

## Loading and announcements

Accessibility checks include:

- Stable loading states in the space a lazy screen will occupy.
- Live-region announcements for saved, failed, and completed changes.
- Accessible names for icon-only buttons.
- Focus styles, keyboard actions, and color contrast.
- Light and dark theme support.

See [Dashboard controls](dashboard-controls.md) for the exact tab and
sortable-heading behavior used by dashboard headers.
