import { useTrip } from "@/components/travel/trip-context"
import { useDayLabel } from "@/components/travel/use-day-label"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { todaysDay } from "@/lib/travel/dates"

/** One of the trip's days, under its label. `from` leaves out the days before it. */
export function DayPick({
  id,
  label,
  from = 1,
  value,
  onPick,
}: {
  id: string
  label: string
  from?: number
  value: number
  onPick: (day: number) => void
}) {
  const dayLabel = useDayLabel()
  const { trip } = useTrip().page
  const today = todaysDay(trip)
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={String(value)} onValueChange={(next) => onPick(Number(next))}>
        <SelectTrigger id={id} className="w-full min-w-0">
          {/* Its number alone, since the date beside it is wider than half the menu. */}
          <SelectValue>Day {value}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {Array.from({ length: trip.days - from + 1 }, (_, index) => from + index).map((day) => (
            <SelectItem key={day} value={String(day)}>
              {dayLabel(day, trip.startDate, today)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
