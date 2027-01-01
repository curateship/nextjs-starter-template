import * as React from "react"

import { useLongPress } from "@/components/travel/use-long-press"

/** Goes inside a row, saying what it is a row of. */
export const holdMark = (id: string) => ({ "data-hold": id })

/** What the row under a click or a finger is, by the mark inside it. Null off the rows, and in a menu opened from one, which is drawn elsewhere on the page. */
function markUnder(event: React.SyntheticEvent): string | null {
  const target = event.target as Element
  if (!event.currentTarget.contains(target)) return null
  const row = target.closest("[data-hold], tr") ?? target.closest("button")
  return row?.getAttribute("data-hold") ?? row?.querySelector("[data-hold]")?.getAttribute("data-hold") ?? null
}

/**
 * Press and hold on one of the shell's rows, which send no such thing
 * themselves (Travel features 11, part 22). Wraps the table or the list. With
 * `rightClick`, a right-click does the same, for rows that don't send that
 * either, such as the shell's side rows.
 */
export function HoldRows({
  onHold,
  rightClick = false,
  children,
}: {
  onHold: (at: { id: string; x: number; y: number }) => void
  rightClick?: boolean
  children: React.ReactNode
}) {
  const row = React.useRef<string | null>(null)
  const { onTouchStart, ...hold } = useLongPress((at) => (row.current ? onHold({ id: row.current, ...at }) : undefined))
  return (
    <div
      className="contents"
      {...hold}
      onTouchStart={(event) => {
        row.current = markUnder(event)
        onTouchStart(event)
      }}
      onContextMenu={(event) => {
        const id = rightClick ? markUnder(event) : null
        if (!id) return
        event.preventDefault()
        onHold({ id, x: event.clientX, y: event.clientY })
      }}
    >
      {children}
    </div>
  )
}
