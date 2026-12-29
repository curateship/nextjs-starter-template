import { wallClockAt } from "@/lib/events/event-time"

/** The site's own day at a moment, "2026-12-29". */
export function siteDay(timeZone: string, at: Date): string {
  return wallClockAt(timeZone, at).slice(0, 10)
}

/**
 * The moment a clock on the site's wall says this day and time.
 *
 * A zone's offset depends on the day, so the first guess is corrected by how
 * far off its own wall clock reads. The second correction is for the two
 * nights a year the clocks change.
 */
export function momentOnSiteDay(timeZone: string, day: string, clock: string): Date {
  const wanted = Date.parse(`${day}T${clock}:00Z`)
  let moment = new Date(wanted)
  for (let turn = 0; turn < 2; turn += 1) {
    const reads = Date.parse(`${wallClockAt(timeZone, moment).slice(0, 16)}:00Z`)
    if (reads === wanted) break
    moment = new Date(moment.getTime() + (wanted - reads))
  }
  return moment
}
