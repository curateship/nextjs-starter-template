import type * as React from "react"

/**
 * A row's small badges after its name, when the list is short of room
 * (polish batch 7, 30 Nov 2026: "Sample CA proxy" showed its two badges and
 * no name, and an email read "willo..."). The shell's `MainCell` never
 * shrinks a badge, so the name gave up every letter first. Two pieces, both
 * handed to the shell's cell from outside it:
 *
 * - **`NAME_ROOM`**, on the list's own box: the name keeps room for about 12
 *   letters, in the open row too.
 * - **`DroppingBadges`**, round the grey badges: they give way before the
 *   name does, and one with no room drops out whole, the last one first,
 *   rather than being cut in half. A red badge stays outside it, so it is
 *   the last thing to go.
 */
export const NAME_ROOM = "[&_td_[data-row-name]]:min-w-[12ch]"

export function DroppingBadges({ children }: { children: React.ReactNode }) {
  // One badge tall: a badge with no room wraps to a second line, which is out of sight. The first line starts with
  // a mark of no width, so a badge wider than the room left wraps away whole too, rather than staying on the
  // first line cut in half: "Young" read "Youn" beside an email at 1440 (polish batch 10). Its -8px cancels the gap.
  return (
    <span className="flex h-5 min-w-0 shrink-[999] flex-wrap content-start items-center gap-x-2 gap-y-5 overflow-hidden">
      <span aria-hidden className="-mr-2 h-5 w-0" />
      {children}
    </span>
  )
}
