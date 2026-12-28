import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatTime, minutesOf } from "@/lib/travel/board"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { LATEST_END, type HoursSpan } from "@/lib/travel/rules"

const DAY_MINUTES = 24 * 60
/** Every half hour of a day. */
const HALF_HOURS = Array.from({ length: 48 }, (_, index) => timeOfMinutes(index * 30))

/**
 * When a day that starts at `from` can end: every half hour after it, and past
 * midnight to 6:00 AM (Travel features 9, part 77), never more than a whole day.
 */
function endsAfter(from: string) {
  const start = minutesOf(from)
  const latest = Math.min(LATEST_END, start + DAY_MINUTES)
  return Array.from({ length: Math.floor((latest - start) / 30) }, (_, index) => {
    const end = start + (index + 1) * 30
    return { time: timeOfMinutes(end % DAY_MINUTES), nextDay: end > DAY_MINUTES }
  })
}

/** From and To, the hours of a trip's days, its weekends or one day. A pick saves by itself, and only what was picked. */
export function HoursFields({ id, value, onPick }: { id: string; value: HoursSpan; onPick: (hours: Partial<HoursSpan>) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <TimeSelect id={`${id}-from`} label="From" value={value.from} times={HALF_HOURS.map((time) => ({ time }))} onPick={(from) => onPick({ from })} />
      <TimeSelect id={`${id}-to`} label="To" value={value.to} times={endsAfter(value.from)} onPick={(to) => onPick({ to })} />
    </div>
  )
}

function TimeSelect({
  id,
  label,
  value,
  times,
  onPick,
}: {
  id: string
  label: string
  value: string
  times: readonly { time: string; nextDay?: boolean }[]
  onPick: (time: string) => void
}) {
  // An end pulled to a quarter past on the Board is in neither list of half hours.
  const listed = times.some(({ time }) => time === value) ? times : [{ time: value }, ...times]
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onPick}>
        <SelectTrigger id={id} className="w-full">
          {/* Without "next day", which the picked row says and a narrow box has no room for. */}
          <SelectValue>{formatTime(value)}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {listed.map(({ time, nextDay }) => (
            <SelectItem key={time} value={time}>
              {formatTime(time)}
              {nextDay ? ", next day" : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
