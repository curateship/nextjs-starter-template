import * as React from "react"

import { QuestionDropdown } from "@/components/shared/clicked-dropdown"

const activities = (count: number) => `${count} ${count === 1 ? "activity" : "activities"}`

/** Clear times in a day's ⋮ asks first (Travel features 9, part 73): there is no way back to the times it takes off. */
export function ClearTimesQuestion({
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
    <QuestionDropdown
      open={open}
      onOpenChange={onClose}
      title={`Clear the times on Day ${day}?`}
      description={
        <>
          {activities(count)} {count === 1 ? "loses its start time and stays" : "lose their start times and stay"} in this order. This can't be
          undone.
          {locked ? ` ${activities(locked)} with a locked time ${locked === 1 ? "keeps it" : "keep theirs"}.` : ""}
        </>
      }
      confirmLabel="Clear times"
      destructive
      loading={busy}
      onConfirm={() => void clear()}
    />
  )
}
