import * as React from "react"

import { useTrip } from "@/components/travel/trip-context"
import { saveRepeatDays } from "@/lib/api/travel/repeats"
import { todaysDay } from "@/lib/travel/dates"

/**
 * Saves that a repeat is skipped today for its rain, once, when the trip is
 * opened (Travel features 9, part 131). Tomorrow the forecast no longer covers
 * today, and the day still says why nothing was on. It is nothing a person
 * asked for, so a save that fails says nothing and is tried on the next visit.
 */
export function useKeepTodaysRain() {
  const { page, repeats, readOnly } = useTrip()
  const { trip } = page
  const kept = React.useRef(new Set<string>())
  React.useEffect(() => {
    const today = todaysDay(trip)
    if (readOnly || today === null) return
    for (const repeat of page.repeats ?? []) {
      const { leftOut } = repeats.plans.get(repeat.id)!
      const rainy = leftOut.filter((each) => each.day === today && each.why === "rain")
      const unsaved = rainy.filter(({ slot }) => !repeat.days.some((row) => row.day === today && row.slot === slot && row.skip === "rain"))
      const key = `${repeat.id} ${today}`
      if (!unsaved.length || kept.current.has(key)) continue
      kept.current.add(key)
      void saveRepeatDays({
        repeatId: repeat.id,
        days: unsaved.map(({ slot }) => ({ day: today, slot })),
        patch: { skip: "rain", rain: unsaved[0].rain },
      }).catch(() => {})
    }
  }, [page.repeats, readOnly, repeats, trip])
}
