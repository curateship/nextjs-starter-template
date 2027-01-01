import { toast } from "sonner"

import type { SavedEvent } from "@/lib/api/events/events"
import { formatEventShortDay } from "@/lib/events/event-time"
import { plural } from "@/lib/format/plural"

/** "Thu, Oct 29", "Thu, Oct 29 and Thu, Nov 5", "a, b and c". */
function listOfDays(days: string[]): string {
  const names = days.map(formatEventShortDay)
  return names.length === 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

/** Says which later dates of a repeat stayed as they were when it changed, and why, from its record and from its row. */
export function sayKeptDates({ keptDates, keptForSignUps, keptForFestivals }: SavedEvent) {
  const say = (days: string[], why: string) => {
    if (!days.length) return
    const them = plural(days.length, "it", "them")
    toast.warning(`${listOfDays(days)} ${why} Open ${them} under Later dates to change or delete ${them}.`, { duration: 15_000 })
  }
  const one = (days: string[]) => days.length === 1
  say(keptDates, one(keptDates) ? "was changed on its own, so kept as it is." : "were changed on their own, so kept as they are.")
  say(keptForSignUps, one(keptForSignUps) ? "has people signed up, so it was kept." : "have people signed up, so they were kept.")
  say(keptForFestivals, one(keptForFestivals) ? "is in a festival, so it was kept." : "are in a festival, so they were kept.")
}
