import type { Day } from "@/lib/fitness/dates"

/**
 * What waits for somebody on their own Programs dashboard (Tyler, 1 Jan 2027,
 * pick 14): a workout left unfinished, a coach's request and the week's
 * check-in, the workout first. Overview's card, the Needs you tab and its
 * count all read this one list.
 */
export type Need =
  | { kind: "workout"; id: string; name: string; day: Day; programId: string }
  | { kind: "coach"; id: string; name: string }
  | { kind: "check-in"; id: string; week: Day }

export function needsYou(page: {
  openWorkout: { id: string; name: string; day: Day; programId: string | null } | null
  coaches: readonly { coachId: string; name: string; accepted: boolean }[]
  checkInDue: { week: Day } | null
}): Need[] {
  const { openWorkout: workout, checkInDue } = page
  return [
    ...(workout?.programId ? [{ kind: "workout" as const, id: workout.id, name: workout.name, day: workout.day, programId: workout.programId }] : []),
    ...page.coaches.filter((coach) => !coach.accepted).map((coach) => ({ kind: "coach" as const, id: coach.coachId, name: coach.name })),
    ...(checkInDue ? [{ kind: "check-in" as const, id: "check-in", week: checkInDue.week }] : []),
  ]
}
