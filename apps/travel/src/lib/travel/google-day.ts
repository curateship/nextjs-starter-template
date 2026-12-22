import { formatTime } from "@/lib/travel/board"

/**
 * When the day's 100 Google lookups start over, on this computer's own clock:
 * "7:00 PM" in Toronto in winter, "12:00 AM" in London (Travel polish 4,
 * part 30). The server counts a day from midnight UTC and doesn't know the
 * person's clock, so the browser works the time out each time it shows. It
 * moves an hour when the clocks change.
 */
export function googleCountStartsAt(now: Date = new Date()) {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
  const two = (value: number) => String(value).padStart(2, "0")
  return formatTime(`${two(next.getHours())}:${two(next.getMinutes())}`)
}
