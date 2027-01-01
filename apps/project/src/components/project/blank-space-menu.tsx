import * as React from "react"

import { CrmRowMenu } from "@/components/crm/crm-row"

type Point = { x: number; y: number }

/**
 * A right-click under a list's rows, where nothing is: one row that starts a
 * new record, at the mouse (Shell look, part 48). Put `onContextMenu` on the
 * box round the list and draw `drawn` beside it. A row answers its own
 * right-click first.
 */
export function useBlankSpaceMenu(item: { label: string; icon: React.ReactNode; onSelect: (at: Point) => void } | null) {
  const [at, setAt] = React.useState<Point | null>(null)
  return {
    onContextMenu: (event: React.MouseEvent) => {
      if (!item || event.defaultPrevented || !(event.target instanceof Element)) return
      // A dropdown drawn elsewhere on the page still passes its right-clicks up to here.
      if (!event.currentTarget.contains(event.target)) return
      if (!event.target.closest("[data-slot=scroll-area-viewport]") || event.target.closest("tr, button, a, input")) return
      event.preventDefault()
      setAt({ x: event.clientX, y: event.clientY })
    },
    drawn:
      item && at ? (
        <CrmRowMenu
          key={`${at.x}-${at.y}`}
          at={at}
          massSelect={null}
          items={[{ label: item.label, icon: item.icon, onSelect: () => item.onSelect(at) }]}
          onClose={() => setAt(null)}
        />
      ) : null,
  }
}
