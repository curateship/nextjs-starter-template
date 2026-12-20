import * as React from "react"

import { CrmRowMenu } from "@/components/crm/crm-row"
import { pinMenuItem } from "@/components/content-app/pinned-mark"

/**
 * The right-click menu of a tracker's videos and posts, whose one row is Pin
 * or Unpin. `openMenu` is what a row or a card calls, and `menu` is drawn
 * beside the list.
 */
export function usePinMenu(pins: ReadonlySet<string>, onPin: (id: string, pinned: boolean) => void) {
  const [at, setAt] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const menu = at ? (
    <CrmRowMenu
      key={`${at.id}-${at.x}-${at.y}`}
      at={at}
      massSelect={null}
      items={[pinMenuItem(pins.has(at.id), () => onPin(at.id, !pins.has(at.id)))]}
      onClose={() => setAt(null)}
    />
  ) : null
  return { openMenu: (id: string, x: number, y: number) => setAt({ id, x, y }), menu }
}
