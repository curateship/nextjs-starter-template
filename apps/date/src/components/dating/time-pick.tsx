import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { hourWords } from "@/lib/dating/phone-clock"

const QUARTERS = [0, 15, 30, 45]

/** "7:30 PM" for a time as it is kept, "19:30". */
export function timeWords(time: string): string {
  const [hour, minutes] = time.split(":").map(Number)
  return hourWords(hour, minutes)
}

/** The times to pick from, a quarter of an hour apart, from one hour up to another. One kept from before that is not on a quarter stays in the list. */
export function timeChoices(kept: string, from = 0, to = 24): { value: string; label: string }[] {
  const times = Array.from({ length: to - from }, (_, at) => from + at).flatMap((hour) => QUARTERS.map((minutes) => `${String(hour).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`))
  if (kept && !times.includes(kept)) times.push(kept)
  return times.sort().map((time) => ({ value: time, label: timeWords(time) }))
}

/** A time of day, the one way Date asks for one: a list of quarter hours. Typing "7:3" goes to it. */
export function TimePick({ id, value, onPick }: { id: string; value: string; onPick: (time: string) => void }) {
  return (
    <Select value={value} onValueChange={onPick}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Pick a time" />
      </SelectTrigger>
      <SelectContent>
        {timeChoices(value).map((time) => (
          <SelectItem key={time.value} value={time.value}>
            {time.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
