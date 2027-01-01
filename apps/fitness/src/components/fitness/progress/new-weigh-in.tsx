import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { WeightBox } from "@/components/fitness/number-box"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { changeWeighIn } from "@/lib/api/fitness/progress"
import { dayOfDate, localDate, todayIn } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Progress's "New …" in the middle header: one weigh-in, the day first, then
 * the weight, with Create weigh-in at the bottom. One weigh-in per day: a
 * second one on the same day replaces the first. Clicking away keeps what was
 * typed for the next opening. Only the person who trains has it.
 */
export function NewWeighIn({ page }: ProgramViewProps) {
  const router = useRouter()
  const id = React.useId()
  const preferences = page.viewData.view === "progress" ? page.viewData.progress.preferences : null
  const today = todayIn(preferences?.timeZone)
  const [open, setOpen] = React.useState(false)
  const [day, setDay] = React.useState(today)
  const [weightKg, setWeightKg] = React.useState<number | null>(null)
  const [run, busy] = useAsyncAction(getFitnessErrorMessage)
  if (!preferences || !page.program.mine) return null

  return (
    <NewRecordDropdown
      label="New weigh-in"
      open={open}
      onOpenChange={setOpen}
      submitLabel="Create weigh-in"
      busy={busy}
      onSubmit={() => {
        if (weightKg === null) return showErrorToast("Type your weight first.")
        void run(async () => {
          await changeWeighIn({ action: "save", day, weightKg })
          await router.invalidate()
          setWeightKg(null)
          setDay(today)
          setOpen(false)
        })
      }}
      trigger={
        <Button type="button" variant="outline" className="@max-3xl:size-8 @max-3xl:px-0" aria-label="New weigh-in">
          <PlusIcon />
          <span className="@max-3xl:hidden">New weigh-in</span>
        </Button>
      }
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-day`}>Day</FieldLabel>
        <DatePicker id={`${id}-day`} value={localDate(day)} onChange={(picked) => setDay(picked ? dayOfDate(picked) : today)} />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-weight`}>Weight</FieldLabel>
        <WeightBox id={`${id}-weight`} label="Weight" labelled body valueKg={weightKg} unit={preferences.unit} onCommit={setWeightKg} />
      </div>
    </NewRecordDropdown>
  )
}
