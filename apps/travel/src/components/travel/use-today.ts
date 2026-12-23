import * as React from "react"

import { todayIn } from "@/lib/travel/dates"

const neverChanges = () => () => {}

/** Today where the reader is, or null in the page the server sends, which can't know it. */
export function useToday() {
  return React.useSyncExternalStore(
    neverChanges,
    () => todayIn(null),
    () => null
  )
}
