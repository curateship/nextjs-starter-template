import { DayField, type OtherDay } from "@/components/travel/day-field"
import { StepArrow } from "@/components/travel/step-arrow"
import { useTrip } from "@/components/travel/trip-context"
import { todaysDay } from "@/lib/travel/dates"

/**
 * The day a tab shows, over it: a box to pick one in, between an arrow back
 * and one on, on the Day tab and the Map tab (Travel trips 4, part 13). The
 * Map's Every day and Ideas are in the box alone; from Every day the arrow on
 * goes to Day 1.
 */
export function DayStrip<Other extends string>({
  value,
  others,
  allDays,
  onPick,
  children,
}: {
  value: number | Other
  others?: readonly OtherDay<Other>[]
  /** The one of `others` that is every day. */
  allDays?: Other
  onPick: (value: number | Other) => void
  /** Words after it. */
  children?: React.ReactNode
}) {
  const { trip } = useTrip().page
  const day = typeof value === "number" ? value : value === allDays ? 0 : null
  return (
    <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2">
      <StepArrow by={-1} unit="day" ended={day === null || day <= 1} onStep={() => onPick(day! - 1)} />
      <DayField
        id="trip-tab-day"
        label="Day"
        className="w-fit shrink"
        value={value}
        others={others}
        days={Array.from({ length: trip.days }, (_, index) => index + 1)}
        startDate={trip.startDate}
        today={todaysDay(trip)}
        onPick={onPick}
      />
      <StepArrow by={1} unit="day" ended={day === null || day >= trip.days} onStep={() => onPick(day! + 1)} />
      {children}
    </div>
  )
}
