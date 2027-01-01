import { DateBox } from "@/components/travel/date-box"
import { useSaveTrip } from "@/components/travel/trip-budget-card"
import { useTrip } from "@/components/travel/trip-context"

/** For what can't show without a start date: it says so, with the date's box right there (Travel trips 4, part 16). */
export function NeedsStartDate() {
  const { readOnly } = useTrip()
  const saveTrip = useSaveTrip()
  return (
    <div className="grid justify-items-start gap-2">
      <p className="text-sm text-muted-foreground">This trip has no start date.</p>
      {readOnly ? null : (
        <DateBox value={null} placeholder="Add a start date" onPick={(day) => (day ? void saveTrip({ startDate: day }) : undefined)} />
      )}
    </div>
  )
}
