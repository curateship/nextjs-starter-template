import type * as React from "react"

/** What a row's own button wears, so the arrow keys find it. */
export const rowMark = { "data-row": "" }

/** Up and down go to the row above and below, and Enter opens the one they are on (pick 17). Goes on whatever holds the rows. */
export function stepRows(event: React.KeyboardEvent<HTMLElement>) {
  const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0
  if (!step || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
  const { target, currentTarget } = event
  // Only from a row: a box, a handle and a menu have their own use for the arrows.
  if (!(target instanceof Element) || !currentTarget.contains(target) || !target.closest("[data-row]")) return
  const rows = [...currentTarget.querySelectorAll<HTMLElement>("[data-row]")]
  event.preventDefault()
  rows[rows.findIndex((row) => row.contains(target)) + step]?.focus()
}
