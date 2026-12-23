import * as React from "react"

import { formatLongDate, todayIn } from "@/lib/travel/dates"
import { binGoesLine } from "@/lib/travel/trip-bin"

const neverChanges = () => () => {}

/**
 * The day a moment fell on where the reader is, so a note written at 9 PM in
 * Toronto isn't dated tomorrow (Travel polish 5, part 12). The server doesn't
 * know the reader's time zone, so its page has the UTC day and the browser
 * puts the right one in as it takes over, with no mismatch between the two.
 */
function useLocalDay(moment: string) {
  return React.useSyncExternalStore(
    neverChanges,
    () => todayIn(null, new Date(moment)),
    () => moment.slice(0, 10)
  )
}

/** "4 Mar 2026", the day a moment fell on. */
export function LocalDate({ moment }: { moment: string }) {
  return <>{formatLongDate(useLocalDay(moment))}</>
}

/** "Goes for good 3 Dec", under a trip or place in the Bin. */
export function BinGoesLine({ deletedAt }: { deletedAt: string }) {
  return <>{binGoesLine(useLocalDay(deletedAt))}</>
}
