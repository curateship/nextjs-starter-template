import * as React from "react"

import { StopCopiesView } from "@/components/copy-trade/copy-dropdown"
import { DropdownViews, DropdownViewsContent } from "@/components/shared/dropdown-view"
import type { ShownView } from "@/components/shared/use-dropdown-at"
import { PopoverTrigger } from "@/components/ui/popover"
import type { CopyListRow } from "@/lib/copy-trade/copies"

/** Stop all: the one question a single copy asks, for every copy at once. */
export function StopAllCopies({
  copies,
  trigger,
  onDone,
}: {
  /** The copies still running or paused. */
  copies: readonly CopyListRow[]
  trigger: React.ReactNode
  onDone: () => Promise<unknown>
}) {
  const [open, setOpen] = React.useState(false)
  const viewRef = React.useRef<ShownView | null>(null)
  const leave = () => setOpen(false)
  return (
    <DropdownViews open={open} onOpenChange={setOpen} viewRef={viewRef}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <DropdownViewsContent align="end" aria-label="Stop all copies">
        <StopCopiesView dropdown={{ back: false, onLeave: leave, onClose: leave }} copies={copies} all onDone={onDone} />
      </DropdownViewsContent>
    </DropdownViews>
  )
}
