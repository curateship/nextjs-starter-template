import * as React from "react"

import { useLongPress } from "@/components/travel/use-long-press"

/** Goes inside a row, saying which place it is. */
export const holdMark = (id: string) => ({ "data-hold": id })

/**
 * Press and hold on a row of the shell's table, which sends no such thing
 * itself (Travel features 11, part 22). Wraps the table, and finds the row a
 * finger rests on by the mark inside it.
 */
export function HoldRows({ onHold, children }: { onHold: (at: { id: string; x: number; y: number }) => void; children: React.ReactNode }) {
  const row = React.useRef<string | null>(null)
  const { onTouchStart, ...hold } = useLongPress((at) => (row.current ? onHold({ id: row.current, ...at }) : undefined))
  return (
    <div
      className="contents"
      {...hold}
      onTouchStart={(event) => {
        const target = event.target as Element
        // A menu or a dropdown opened from a row is drawn elsewhere on the page, and is no part of it.
        const on = event.currentTarget.contains(target) ? target.closest("tr, [data-hold]") : null
        row.current = on?.getAttribute("data-hold") ?? on?.querySelector("[data-hold]")?.getAttribute("data-hold") ?? null
        onTouchStart(event)
      }}
    >
      {children}
    </div>
  )
}
