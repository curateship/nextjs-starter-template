import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const activities = (count: number) => `${count} ${count === 1 ? "activity" : "activities"}`

/** Clear times in a day's ⋮ asks first (Travel features 9, part 73): there is no way back to the times it takes off. */
export function ClearTimesDialog({
  day,
  open,
  count,
  locked,
  onClear,
  onClose,
}: {
  day: number
  open: boolean
  /** How many cards lose their time. */
  count: number
  /** How many keep it, because it is locked. */
  locked: number
  onClear: () => Promise<boolean>
  onClose: () => void
}) {
  const [busy, setBusy] = React.useState(false)
  async function clear() {
    setBusy(true)
    const ok = await onClear()
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Dialog open={open} onOpenChange={(next) => (next || busy ? undefined : onClose())}>
      <DialogContent variant="admin" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Clear the times on Day {day}?</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>
            {activities(count)} {count === 1 ? "loses its start time and stays" : "lose their start times and stay"} in this order. This can't be
            undone.
            {locked ? ` ${activities(locked)} with a locked time ${locked === 1 ? "keeps it" : "keep theirs"}.` : ""}
          </DialogDescription>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void clear()}>
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Clear times
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
