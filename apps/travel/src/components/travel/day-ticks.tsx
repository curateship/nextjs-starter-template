import * as React from "react"

import { DayFinder } from "@/components/travel/day-finder"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { showErrorToast } from "@/lib/toast/error-toast"
import { tickedRowRef } from "@/lib/travel/ticked-row"

const showRow = tickedRowRef('[data-slot="scroll-area-viewport"]')

/** Days to tick in a menu, with a box to find one in, then "Copy to 4 days" (Travel features 9, part 148). Enter in the box ticks. */
export function DayTicks({
  days,
  startDate,
  openOn,
  verb,
  name,
  onDone,
}: {
  days: readonly number[]
  startDate: string | null
  /** The day the list opens on. */
  openOn: number
  /** What the button does, such as "Copy". */
  verb: string
  name: (day: number) => string
  onDone: (days: number[]) => void
}) {
  const [ticked, setTicked] = React.useState<readonly number[]>([])
  const tick = (day: number) =>
    setTicked((was) => (was.includes(day) ? was.filter((each) => each !== day) : [...was, day].sort((a, b) => a - b)))
  return (
    <>
      <DayFinder days={days} startDate={startDate} onPick={(day) => tick(day!)}>
        {(day) => (
          <label
            ref={day === openOn ? showRow : undefined}
            className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2.5 hover:bg-accent has-focus-visible:bg-accent"
          >
            <Checkbox checked={ticked.includes(day!)} onCheckedChange={() => tick(day!)} />
            <span className="truncate">{name(day!)}</span>
          </label>
        )}
      </DayFinder>
      <div className="p-1">
        <Button
          type="button"
          size="sm"
          className="w-full"
          onClick={() => (ticked.length ? onDone([...ticked]) : showErrorToast(`Tick the days to ${verb.toLowerCase()} to first.`))}
        >
          {ticked.length ? `${verb} to ${ticked.length} ${ticked.length === 1 ? "day" : "days"}` : verb}
        </Button>
      </div>
    </>
  )
}
