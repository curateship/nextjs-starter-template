import type { CoachClient } from "@/lib/api/fitness/coaching"
import { daysBetween, type Day } from "@/lib/fitness/dates"
import type { ClientNeed } from "@/lib/fitness/programs-search"

/** "Push, 2 days ago", a client's last finished workout. */
export function lastWorkoutWords(lastWorkout: NonNullable<CoachClient["overview"]>["lastWorkout"], today: Day) {
  if (!lastWorkout) return "Nothing yet"
  const ago = daysBetween(lastWorkout.day, today)
  const when = ago <= 0 ? "today" : ago === 1 ? "yesterday" : `${ago} days ago`
  return `${lastWorkout.name}, ${when}`
}

/** Clients' Filter rows, and the numbers on Overview that open them (Tyler, 1 Jan 2027, pick 58). */
export function clientNeeds(client: CoachClient, need: ClientNeed): boolean {
  if (need === "waiting") return !client.accepted
  if (need === "missed") return (client.overview?.missed ?? 0) > 0
  return client.overview?.checkInUnread ?? false
}
