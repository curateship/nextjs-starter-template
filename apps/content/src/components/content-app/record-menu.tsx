import type * as React from "react"

/**
 * The parts of every record ⋮ in Content (Tyler, 3 Dec 2026: "do a scan of
 * the app and make sure all the 3 dot dropdown share this ui", then "other 3
 * dot dropdown still has the old broken ui"): a tab of the `TabbedMenu`
 * holds the record's grey `PickGroup` first, anything that must be said under
 * it, then its actions as `MenuAction` rows, Delete in red last. There are no
 * lines between the parts and no room under the last row past the menu's own
 * 4px (Tyler: "remove these borders and there's an extra spacing in the
 * bottom below delete"). A tab other than General, such as an account's
 * Setup, starts at the same 12px and ends 12px above the foot, as it ends in
 * a group rather than a row. A ⋮ of actions alone, such as a flow's Duplicate
 * and Delete, stays the plain `FoldingMenu` with no lines (the Admin 3 panel
 * design). `workspace/docs/record-menu.md`.
 */

/**
 * A tab's body: the group 12px under the tabs (the menu's own 4px and 8px
 * here) and 12px in from the sides, 8px between the parts, and nothing at
 * the foot past the menu's own 4px.
 */
export function RecordMenuBody({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-2 px-3 pt-2">{children}</div>
}

/** The action rows, one under the next, pulled 4px out so their icons sit where a video's ⋮ has them. */
export function RecordMenuActions({ children }: { children: React.ReactNode }) {
  return <div className="-mx-1 grid">{children}</div>
}
