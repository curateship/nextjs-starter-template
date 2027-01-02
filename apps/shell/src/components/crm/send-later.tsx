import * as React from "react"
import { CalendarClockIcon, SunriseIcon } from "lucide-react"

import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { formatSendAt, mondayMorning, pickedMoment, tomorrowMorning } from "@/lib/crm/send-later"
import { dropdownRow } from "@/lib/layout/dropdown-look"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { onSingleClick } from "@/lib/on-single-click"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * What the footer's Send later button drops (CRM task 38, part 6; Tyler, 30
 * Dec 2026: "the send later should be its own button"): Tomorrow morning,
 * Monday morning, or Pick a time, which opens in the same box. Each hands back
 * the exact moment, worked out in the person's own clock.
 */
export function SendLaterView({ back, onLeave, onClose, onPick }: ActionView & { onPick: (sendAt: Date) => void }) {
  const [picking, setPicking] = React.useState(false)
  const [from] = React.useState(() => new Date())
  const pick = (sendAt: Date) => {
    onClose()
    onPick(sendAt)
  }
  if (picking) {
    return <PickTimeView key="time" title="Pick a time" submitLabel="Schedule" onLeave={() => setPicking(false)} onPick={pick} />
  }
  const mornings = [
    { label: "Tomorrow morning", at: tomorrowMorning(from) },
    { label: "Monday morning", at: mondayMorning(from) },
  ]
  return (
    <DropdownView key="list" title="Send later" back={back} flush onLeave={onLeave}>
      <div className="grid p-1.5">
        {mornings.map(({ label, at }) => (
          <button key={label} type="button" className={ROW} onClick={onSingleClick(() => pick(at))}>
            <SunriseIcon />
            {label}
            <span className="ml-auto text-xs text-muted-foreground">{formatSendAt(at, from)}</span>
          </button>
        ))}
        <button type="button" className={ROW} onClick={() => setPicking(true)}>
          <CalendarClockIcon />
          Pick a time
        </button>
      </div>
    </DropdownView>
  )
}

const ROW = cn(
  dropdownRow,
  "[&_svg]:size-4 [&_svg]:text-muted-foreground",
  focusRingInset
)

/**
 * A day and a time as a dropdown's view, its one button in the grey footer
 * (Tyler, 1 Jan 2027: "make sure bottom buttons in the 3 dot dropdown are in
 * the footer"). Send later's Pick a time, and a scheduled reply's Change. A
 * time already gone is refused here with the reason rather than at the server.
 */
export function PickTimeView({
  title,
  submitLabel,
  initial,
  back = true,
  onLeave,
  onPick,
}: {
  title: string
  submitLabel: string
  initial?: Date
  /** Off where this view is the whole dropdown, as it is for Change. */
  back?: boolean
  onLeave: () => void
  onPick: (sendAt: Date) => void
}) {
  const start = initial ?? tomorrowMorning(new Date())
  const [day, setDay] = React.useState<Date | undefined>(start)
  const [time, setTime] = React.useState(
    `${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`
  )
  const id = React.useId()

  const submit = () => {
    const at = pickedMoment(day, time)
    if (!at) {
      showErrorToast("Pick a day and a time.")
      return
    }
    if (at.getTime() <= Date.now()) {
      showErrorToast("That time has already gone. Pick a later one.")
      return
    }
    onPick(at)
  }

  return (
    <DropdownView
      title={title}
      back={back}
      onLeave={onLeave}
      onSubmit={submit}
      footer={
        <Button type="submit" size="sm">
          {submitLabel}
        </Button>
      }
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-day`}>Day</FieldLabel>
        <DatePicker id={`${id}-day`} value={day} onChange={setDay} className="w-full" />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-time`}>Time</FieldLabel>
        <Input id={`${id}-time`} type="time" value={time} onChange={(event) => setTime(event.target.value)} />
      </div>
    </DropdownView>
  )
}
