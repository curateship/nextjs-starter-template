import type * as React from "react"

import { useProgramAction } from "@/components/fitness/program/use-program-action"
import type { useRowPicks } from "@/components/fitness/row-picks"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"

/** "3 selected" on History and Photos, with Delete last under a line. Delete moves them to the Bin, so it never asks. */
export function PickedMenu({
  picks,
  onDelete,
  children,
}: {
  picks: ReturnType<typeof useRowPicks>
  /** Left out for a coach, who deletes nothing. */
  onDelete?: (ids: string[]) => Promise<unknown>
  /** Its other rows, such as Compare. */
  children?: React.ReactNode
}) {
  const [act, busy] = useProgramAction()
  const ids = [...picks.ids]
  if (ids.length === 0) return null
  return (
    <SelectedMenu
      count={ids.length}
      busy={busy}
      onClear={picks.clear}
      main={({ close }) => (
        <>
          {children}
          {children && onDelete ? <SelectedMenuSeparator /> : null}
          {onDelete ? (
            <SelectedMenuRow
              className="text-destructive hover:text-destructive"
              onClick={() => {
                close()
                void act(() => onDelete(ids)).then((done) => done && picks.clear())
              }}
            >
              Delete
            </SelectedMenuRow>
          ) : null}
        </>
      )}
      pages={{}}
    />
  )
}
