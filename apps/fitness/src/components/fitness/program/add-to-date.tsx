import * as React from "react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { changeProgram } from "@/lib/api/fitness/programs"
import { logWorkout } from "@/lib/api/fitness/workouts"
import { dayOfDate, localDate, WEEKDAY_LABELS, type Day } from "@/lib/fitness/dates"
import { showErrorToast } from "@/lib/toast/error-toast"

const EMPTY = "empty"

/**
 * One workout on one date (Tyler, 1 Jan 2027, pick 72): one of the week's, or
 * an empty one with a name. A past date logs a workout that was forgotten and
 * opens it, so its sets can be typed. Today or later plans an extra. The week
 * itself stays as it is.
 */
export function AddToDateView({ page, go, start, ...dropdown }: ActionView & Pick<ProgramViewProps, "page" | "go"> & { start: Day }) {
  const id = React.useId()
  const [act, busy] = useProgramAction()
  const [day, setDay] = React.useState(start)
  const [pick, setPick] = React.useState(page.week[0]?.id ?? EMPTY)
  const [name, setName] = React.useState("")
  const past = day < page.today
  const empty = pick === EMPTY
  return (
    <DropdownView
      title={past ? "Log a workout" : "Plan a workout"}
      tip={past ? "For one you did and forgot to log. Next time's weights stay as they are." : "On this date only. Your week stays as it is."}
      back={dropdown.back}
      busy={busy}
      dirty={name.trim() !== ""}
      onLeave={dropdown.onLeave}
      onSubmit={() => {
        if (empty && !name.trim()) return showErrorToast("Give the workout a name.")
        const what = { programId: page.program.id, day, ...(empty ? { name: name.trim() } : { dayId: pick }) }
        void act(async () => {
          if (past) go({ workout: (await logWorkout({ action: "past", ...what })).id, open: undefined })
          else await changeProgram({ action: "planExtra", ...what })
        }).then((done) => done && dropdown.onClose())
      }}
      footer={<FormButtons submitLabel={past ? "Log workout" : "Plan workout"} busy={busy} onCancel={dropdown.onClose} />}
    >
      <div className="grid gap-2">
        <Label htmlFor={`${id}-day`}>Date</Label>
        <DatePicker id={`${id}-day`} value={localDate(day)} onChange={(date) => date && setDay(dayOfDate(date))} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-what`}>Workout</Label>
        <Select value={pick} onValueChange={setPick}>
          <SelectTrigger id={`${id}-what`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {page.week.map((entry) => (
              <SelectItem key={entry.id} value={entry.id}>
                {entry.name}, {WEEKDAY_LABELS[entry.weekday]}
              </SelectItem>
            ))}
            <SelectItem value={EMPTY}>An empty workout</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {empty ? (
        <div className="grid gap-2">
          <Label htmlFor={`${id}-name`}>Name</Label>
          <Input id={`${id}-name`} value={name} maxLength={80} placeholder="Long run" onChange={(event) => setName(event.target.value)} />
        </div>
      ) : null}
    </DropdownView>
  )
}
