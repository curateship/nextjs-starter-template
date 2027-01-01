import type { Movement } from "@/lib/fitness/exercise-catalog"

/** The rests every choice of rest offers, in seconds. */
export const REST_SECONDS = [60, 90, 120, 180] as const

type UsualSets = {
  sets: number
  reps: number
  /** A Calisthenics move's range; empty for a lift with a weight. */
  repsMin: number | null
  repsMax: number | null
  restSeconds: number
}

/**
 * The sets, reps and rest an exercise starts with: 5 reps and 3:00 for a
 * compound lift, 10 and 1:30 for an isolation one. A Calisthenics move has a
 * range instead, 8 to 12 or 20 to 40 seconds for a hold, with 2:00 rest.
 */
export function usualSets(exercise: { movement: Movement; isTimed: boolean }, calisthenics: boolean): UsualSets {
  if (calisthenics) {
    const [from, to] = exercise.isTimed ? [20, 40] : [8, 12]
    return { sets: 3, reps: from, repsMin: from, repsMax: to, restSeconds: 120 }
  }
  const small = exercise.movement === "isolation"
  return { sets: 3, reps: small ? 10 : 5, repsMin: null, repsMax: null, restSeconds: small ? 90 : 180 }
}
